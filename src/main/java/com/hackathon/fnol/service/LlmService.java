package com.hackathon.fnol.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.fnol.dto.FnolDto;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class LlmService {

    private static final Logger log = LoggerFactory.getLogger(LlmService.class);

    @Value("${llm.provider:openai}")
    private String provider;

    @Value("${llm.api.key:}")
    private String apiKey;

    @Value("${llm.api.url:}")
    private String apiUrl;

    @Value("${llm.model:gpt-4o-mini}")
    private String model;

    @Value("${llm.api.version:}")
    private String apiVersion;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final RestTemplate restTemplate = new RestTemplate();

    public FnolDto extractFnol(String unstructuredText) {
        log.info("Extracting FNOL from text. Length: {}", unstructuredText.length());

        if (apiKey == null || apiKey.trim().isEmpty()) {
            log.warn("LLM API Key is missing. Falling back to local smart parser.");
            return extractUsingFallbackParser(unstructuredText);
        }

        try {
            return extractUsingLlm(unstructuredText);
        } catch (Exception e) {
            log.error("Failed to extract using LLM, falling back to local smart parser. Error: {}", e.getMessage(), e);
            return extractUsingFallbackParser(unstructuredText);
        }
    }

    private FnolDto extractUsingLlm(String text) throws Exception {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);

        if ("azure".equalsIgnoreCase(provider)) {
            headers.set("api-key", apiKey);
        } else {
            headers.set("Authorization", "Bearer " + apiKey);
        }

        // System prompt design for high-quality structured extraction
        String systemPrompt = "You are an AI assistant designed to extract structured claims details from unstructured First Notice of Loss (FNOL) documents. " +
                "Extract the following fields in JSON format:\n" +
                "- policyNumber: The insurance policy number (return null if not found)\n" +
                "- incidentDate: The date of the incident/accident formatted exactly as YYYY-MM-DD (return null if not found)\n" +
                "- claimType: The type of claim, e.g. Collision, Theft, Comprehensive, etc. (return null if not found)\n" +
                "- location: The address, city, state, or ZIP code where the incident occurred (return null if not found)\n" +
                "- description: A summary of what happened. This field is mandatory; if no description is provided, summarize the overall incident text. " +
                "Do not invent/hallucinate any information. If a field is missing, return null.";

        // Request Body construction
        Map<String, Object> requestBody = new HashMap<>();
        if (!"azure".equalsIgnoreCase(provider)) {
            requestBody.put("model", model);
        }

        // Enable structured JSON mode
        Map<String, String> responseFormat = new HashMap<>();
        responseFormat.put("type", "json_object");
        requestBody.put("response_format", responseFormat);

        List<Map<String, String>> messages = new ArrayList<>();
        messages.add(Map.of("role", "system", "content", systemPrompt));
        messages.add(Map.of("role", "user", "content", text));
        requestBody.put("messages", messages);

        String payload = objectMapper.writeValueAsString(requestBody);
        HttpEntity<String> entity = new HttpEntity<>(payload, headers);

        ResponseEntity<String> response = restTemplate.postForEntity(apiUrl, entity, String.class);
        if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
            JsonNode root = objectMapper.readTree(response.getBody());
            String jsonOutput = root.path("choices").path(0).path("message").path("content").asText();
            
            // Sanitize in case LLM wraps JSON in markdown fences
            jsonOutput = sanitizeJson(jsonOutput);
            
            log.info("LLM Raw JSON Response: {}", jsonOutput);
            JsonNode extractedNode = objectMapper.readTree(jsonOutput);

            String policyNumber = getOrNull(extractedNode, "policyNumber");
            String incidentDateStr = getOrNull(extractedNode, "incidentDate");
            String claimType = getOrNull(extractedNode, "claimType");
            String description = getOrNull(extractedNode, "description");
            String location = getOrNull(extractedNode, "location");

            LocalDate incidentDate = null;
            if (incidentDateStr != null) {
                try {
                    incidentDate = LocalDate.parse(incidentDateStr);
                } catch (Exception ex) {
                    log.warn("Failed to parse date extracted by LLM: {}", incidentDateStr);
                }
            }

            return FnolDto.builder()
                    .policyNumber(policyNumber)
                    .incidentDate(incidentDate)
                    .claimType(claimType)
                    .description(description)
                    .location(location)
                    .build();
        } else {
            throw new RuntimeException("LLM Request failed with status code: " + response.getStatusCode());
        }
    }

    private String sanitizeJson(String json) {
        if (json == null) return "{}";
        json = json.trim();
        if (json.startsWith("```")) {
            // strip markdown ```json ... ```
            json = json.replaceAll("^```json\\s*", "");
            json = json.replaceAll("^```\\s*", "");
            json = json.replaceAll("\\s*```$", "");
        }
        return json.trim();
    }

    private String getOrNull(JsonNode node, String fieldName) {
        JsonNode field = node.path(fieldName);
        if (field.isMissingNode() || field.isNull() || "null".equalsIgnoreCase(field.asText())) {
            return null;
        }
        return field.asText().trim().isEmpty() ? null : field.asText();
    }

    /**
     * Highly advanced regex-based parser that handles key-value structures
     * and normalizes missing fields and date formats without calling the LLM.
     */
    public FnolDto extractUsingFallbackParser(String text) {
        String policyNumber = extractPattern(text, "(?i)Policy\\s*(?:Number|No\\.?)[:\\s]+([A-Z0-9\\-]+)");
        String dateStr = extractPattern(text, "(?i)(?:Date of Loss|Incident Date|Date)[:\\s]+([0-9\\-/]{8,10})");
        String location = extractPattern(text, "(?i)Location[:\\s]+([^\\r\\n]+)");
        String claimType = extractPattern(text, "(?i)(?:Type|Claim Type)[:\\s]+([^\\r\\n]+)");
        String description = extractPattern(text, "(?i)Description[:\\s]+([^\\r\\n]+)");

        // Clean values
        if (policyNumber == null && text.contains("PA-")) {
            // Secondary check for typical policy pattern
            Pattern p = Pattern.compile("PA-\\d+");
            Matcher m = p.matcher(text);
            if (m.find()) {
                policyNumber = m.group();
            }
        }

        LocalDate incidentDate = null;
        if (dateStr != null) {
            incidentDate = parseDateString(dateStr);
        }

        // If description is missing, generate a snippet from the text
        if (description == null || description.trim().isEmpty()) {
            if (text.length() > 100) {
                description = text.substring(0, 100) + "...";
            } else {
                description = text;
            }
        }

        return FnolDto.builder()
                .policyNumber(policyNumber)
                .incidentDate(incidentDate)
                .claimType(claimType)
                .description(description)
                .location(location)
                .build();
    }

    private String extractPattern(String text, String regex) {
        Pattern pattern = Pattern.compile(regex);
        Matcher matcher = pattern.matcher(text);
        if (matcher.find()) {
            return matcher.group(1).trim();
        }
        return null;
    }

    private LocalDate parseDateString(String dateStr) {
        List<String> formats = Arrays.asList(
                "MM/dd/yyyy", "yyyy-MM-dd", "MM-dd-yyyy", "dd/MM/yyyy", "dd-MM-yyyy"
        );
        for (String format : formats) {
            try {
                return LocalDate.parse(dateStr, DateTimeFormatter.ofPattern(format));
            } catch (Exception ignored) {}
        }
        return null;
    }
}
