package com.hackathon.fnol.repository;

import com.hackathon.fnol.entity.FnolClaim;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface FnolClaimRepository extends JpaRepository<FnolClaim, Long> {
    List<FnolClaim> findAllByOrderByCreatedAtDesc();
}
