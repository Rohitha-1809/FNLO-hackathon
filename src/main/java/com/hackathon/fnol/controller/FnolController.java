package com.hackathon.fnol.controller;

import com.hackathon.fnol.dto.FnolDto;
import com.hackathon.fnol.entity.FnolClaim;
import com.hackathon.fnol.service.FnolService;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/fnol")
@CrossOrigin(origins = "*") // Allow requests from dev server
public class FnolController {

    private static final Logger log = LoggerFactory.getLogger(FnolController.class);

    private final FnolService fnolService;

    public FnolController(FnolService fnolService) {
        this.fnolService = fnolService;
    }

    @PostMapping("/extract")
    public ResponseEntity<FnolDto> extract(
            @RequestParam(value = "file", required = false) MultipartFile file,
            @RequestParam(value = "text", required = false) String text) {
        log.info("Received request to extract FNOL. File empty: {}, Text length: {}", 
                file == null || file.isEmpty(), text == null ? 0 : text.length());
        
        try {
            FnolDto extracted = fnolService.extract(file, text);
            return ResponseEntity.ok(extracted);
        } catch (IllegalArgumentException e) {
            log.warn("Validation error during extraction: {}", e.getMessage());
            return ResponseEntity.badRequest().body(null);
        } catch (IOException e) {
            log.error("IO Exception occurred during file extraction: {}", e.getMessage(), e);
            return ResponseEntity.internalServerError().body(null);
        }
    }

    @PostMapping("/save")
    public ResponseEntity<Map<String, Object>> save(@Valid @RequestBody FnolDto dto) {
        log.info("Received request to save FNOL: {}", dto);
        try {
            Long id = fnolService.save(dto);
            Map<String, Object> response = new HashMap<>();
            response.put("id", id);
            response.put("message", "FNOL claim saved successfully.");
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            log.warn("Validation error during save: {}", e.getMessage());
            Map<String, Object> errorResponse = new HashMap<>();
            errorResponse.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(errorResponse);
        }
    }

    @GetMapping("/list")
    public ResponseEntity<List<FnolClaim>> list() {
        log.info("Received request to fetch FNOL claims list.");
        List<FnolClaim> list = fnolService.list();
        return ResponseEntity.ok(list);
    }
}
