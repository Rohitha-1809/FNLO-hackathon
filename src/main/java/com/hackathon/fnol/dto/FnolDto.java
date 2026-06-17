package com.hackathon.fnol.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FnolDto {
    private String policyNumber;
    private LocalDate incidentDate;
    private String claimType;
    
    @NotBlank(message = "Description is mandatory")
    private String description;
    
    private String location;
    private String status;
}
