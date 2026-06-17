package com.hackathon.fnol;

import com.hackathon.fnol.dto.FnolDto;
import com.hackathon.fnol.entity.FnolClaim;
import com.hackathon.fnol.repository.FnolClaimRepository;
import com.hackathon.fnol.service.LlmService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class FnolApplicationTests {

    @Autowired
    private LlmService llmService;

    @Autowired
    private FnolClaimRepository repository;

    @Test
    void contextLoads() {
        // Basic context loading check
    }

    @Test
    void testFallbackRegexParser() {
        // Test parsing structured claim document text (e.g. from the user's auto policy sample)
        String claimText = "FIRST NOTICE OF LOSS (FNOL)\n" +
                "Policy Information\n" +
                "Policy Number: PA-987654321\n" +
                "Driver Information\n" +
                "Driver Name: John Doe\n" +
                "Incident Details\n" +
                "Date of Loss: 02/10/2026 08:30 AM\n" +
                "Location: Austin, TX 73301\n" +
                "Type: Collision\n" +
                "Description: Rear-end collision at traffic signal\n";

        FnolDto extracted = llmService.extractUsingFallbackParser(claimText);

        assertNotNull(extracted);
        assertEquals("PA-987654321", extracted.getPolicyNumber());
        assertEquals(LocalDate.of(2026, 2, 10), extracted.getIncidentDate());
        assertEquals("Collision", extracted.getClaimType());
        assertEquals("Austin, TX 73301", extracted.getLocation());
        assertEquals("Rear-end collision at traffic signal", extracted.getDescription());
    }

    @Test
    void testRepositoryOperations() {
        long initialCount = repository.count();
        
        FnolClaim newClaim = FnolClaim.builder()
                .policyNumber("PA-TEST-123")
                .incidentDate(LocalDate.of(2026, 6, 17))
                .claimType("Windshield")
                .description("Rock chipped the windshield on the highway.")
                .location("Dallas, TX")
                .status("NEW")
                .build();

        FnolClaim saved = repository.save(newClaim);
        assertNotNull(saved.getId());
        assertEquals(initialCount + 1, repository.count());

        List<FnolClaim> claims = repository.findAllByOrderByCreatedAtDesc();
        assertFalse(claims.isEmpty());
        assertEquals("PA-TEST-123", claims.get(0).getPolicyNumber());
    }
}
