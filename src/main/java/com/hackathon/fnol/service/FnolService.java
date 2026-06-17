package com.hackathon.fnol.service;

import com.hackathon.fnol.dto.FnolDto;
import com.hackathon.fnol.entity.FnolClaim;
import com.hackathon.fnol.repository.FnolClaimRepository;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class FnolService {

    private static final Logger log = LoggerFactory.getLogger(FnolService.class);

    private final FnolClaimRepository repository;
    private final PdfExtractionService pdfExtractionService;
    private final LlmService llmService;

    public FnolService(FnolClaimRepository repository,
                       PdfExtractionService pdfExtractionService,
                       LlmService llmService) {
        this.repository = repository;
        this.pdfExtractionService = pdfExtractionService;
        this.llmService = llmService;
    }

    public FnolDto extract(MultipartFile file, String manualText) throws IOException {
        String claimText = "";
        if (file != null && !file.isEmpty()) {
            claimText = pdfExtractionService.extractText(file);
        } else if (manualText != null && !manualText.trim().isEmpty()) {
            claimText = manualText;
        }

        if (claimText.trim().isEmpty()) {
            throw new IllegalArgumentException("No text or file content provided for extraction.");
        }

        return llmService.extractFnol(claimText);
    }

    @Transactional
    public Long save(FnolDto dto) {
        log.info("Saving FNOL claim for Policy Number: {}", dto.getPolicyNumber());
        
        // Basic validation
        if (dto.getDescription() == null || dto.getDescription().trim().isEmpty()) {
            throw new IllegalArgumentException("Claim description cannot be empty.");
        }

        FnolClaim claim = FnolClaim.builder()
                .policyNumber(dto.getPolicyNumber())
                .incidentDate(dto.getIncidentDate())
                .claimType(dto.getClaimType())
                .description(dto.getDescription())
                .location(dto.getLocation())
                .status(dto.getStatus() != null ? dto.getStatus() : "NEW")
                .build();

        FnolClaim saved = repository.save(claim);
        return saved.getId();
    }

    public List<FnolClaim> list() {
        log.info("Fetching all claims ordered by creation date.");
        return repository.findAllByOrderByCreatedAtDesc();
    }

    /**
     * Seeds the database with at least 5 sample records upon application initialization.
     * Contains the sample auto policy claim shown in the user's photo.
     */
    @PostConstruct
    @Transactional
    public void seedSampleRecords() {
        if (repository.count() > 0) {
            return;
        }
        log.info("Seeding database with sample claims...");

        // Claim 1: From the user's auto policy sample screenshot
        repository.save(FnolClaim.builder()
                .policyNumber("PA-987654321")
                .incidentDate(LocalDate.of(2026, 2, 10))
                .claimType("Collision")
                .description("Rear-end collision at traffic signal. Insured John Doe hit from behind by Toyota Camry. Rear bumper damage.")
                .location("Austin, TX 73301")
                .status("NEW")
                .build());

        // Claim 2: Windstorm comprehensive claim
        repository.save(FnolClaim.builder()
                .policyNumber("PA-112233445")
                .incidentDate(LocalDate.of(2026, 5, 12))
                .claimType("Comprehensive")
                .description("A large tree branch fell on the windshield during a severe windstorm. Windshield is completely shattered.")
                .location("Seattle, WA 98101")
                .status("REVIEWED")
                .build());

        // Claim 3: Catalytic converter theft
        repository.save(FnolClaim.builder()
                .policyNumber("PA-556677889")
                .incidentDate(LocalDate.of(2026, 4, 3))
                .claimType("Theft")
                .description("Left passenger window smashed and catalytic converter stolen from driveway overnight. Police report filed.")
                .location("Los Angeles, CA 90001")
                .status("NEW")
                .build());

        // Claim 4: Highway merge side impact
        repository.save(FnolClaim.builder()
                .policyNumber("PA-998877665")
                .incidentDate(LocalDate.of(2026, 3, 20))
                .claimType("Collision")
                .description("Sideswiped by a commercial semi-truck while merging onto the highway. Major scrapes along driver side panels.")
                .location("Chicago, IL 60601")
                .status("REVIEWED")
                .build());

        // Claim 5: Hail storm comprehensive
        repository.save(FnolClaim.builder()
                .policyNumber("PA-443322110")
                .incidentDate(LocalDate.of(2026, 6, 1))
                .claimType("Comprehensive")
                .description("Severe hail storm caused multiple small dents across hood, roof, and trunk. No glass damage.")
                .location("Denver, CO 80201")
                .status("NEW")
                .build());

        log.info("Database seeding complete. Seeded {} records.", repository.count());
    }
}
