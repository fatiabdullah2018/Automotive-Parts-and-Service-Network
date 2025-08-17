import { describe, it, expect, beforeEach } from "vitest"

describe("Quality Assurance Contract", () => {
  let contractState
  let mockBlockHeight = 1000
  let nextReviewId = 1
  const minCertificationScore = 70
  const certificationValidityPeriod = 31536000
  
  beforeEach(() => {
    contractState = {
      certificationAuthorities: new Map(),
      technicianCertifications: new Map(),
      serviceQualityReviews: new Map(),
      technicianPerformance: new Map(),
      qualityStandards: new Map(),
      technicianTrainingRecords: new Map(),
    }
    nextReviewId = 1
    mockBlockHeight = 1000
  })
  
  const mockContract = {
    registerCertificationAuthority: (
        authority,
        organizationName,
        accreditationLevel,
        authorizedSpecializations,
        sender,
    ) => {
      if (sender !== "CONTRACT-OWNER") return { error: "ERR-NOT-AUTHORIZED" }
      if (!organizationName || organizationName.length === 0) return { error: "ERR-INVALID-INPUT" }
      if (accreditationLevel > 5) return { error: "ERR-INVALID-INPUT" }
      
      contractState.certificationAuthorities.set(authority, {
        organizationName,
        accreditationLevel,
        authorizedSpecializations,
        isActive: true,
        registeredAt: mockBlockHeight,
      })
      return { success: true }
    },
    
    issueCertification: (technician, certificationLevel, specializations, totalScore, sender) => {
      const authority = contractState.certificationAuthorities.get(sender)
      if (!authority || !authority.isActive) return { error: "ERR-NOT-AUTHORIZED" }
      if (certificationLevel > 5) return { error: "ERR-INVALID-INPUT" }
      if (totalScore < minCertificationScore) return { error: "ERR-INVALID-CERTIFICATION" }
      
      const expiryDate = mockBlockHeight + certificationValidityPeriod
      contractState.technicianCertifications.set(technician, {
        certificationLevel,
        specializations,
        certificationDate: mockBlockHeight,
        expiryDate,
        certifyingAuthority: sender,
        totalScore,
        isActive: true,
        renewalCount: 0,
      })
      
      contractState.technicianPerformance.set(technician, {
        totalServices: 0,
        averageRating: 0,
        totalReviews: 0,
        specializationScores: [],
        lastUpdated: mockBlockHeight,
        performanceTrend: "new",
        warningCount: 0,
        commendationCount: 0,
      })
      
      return { success: true }
    },
    
    renewCertification: (technician, newTotalScore, additionalSpecializations, sender) => {
      const cert = contractState.technicianCertifications.get(technician)
      if (!cert) return { error: "ERR-TECHNICIAN-NOT-FOUND" }
      
      const authority = contractState.certificationAuthorities.get(sender)
      if (!authority || !authority.isActive) return { error: "ERR-NOT-AUTHORIZED" }
      if (newTotalScore < minCertificationScore) return { error: "ERR-INVALID-CERTIFICATION" }
      
      const newExpiry = mockBlockHeight + certificationValidityPeriod
      cert.certificationDate = mockBlockHeight
      cert.expiryDate = newExpiry
      cert.totalScore = newTotalScore
      cert.renewalCount += 1
      contractState.technicianCertifications.set(technician, cert)
      
      return { success: true }
    },
    
    submitQualityReview: (
        serviceId,
        technician,
        serviceProvider,
        overallRating,
        technicalSkill,
        communication,
        timeliness,
        professionalism,
        reviewText,
        sender,
    ) => {
      const isValidRating = (rating) => rating >= 1 && rating <= 10
      if (
          !isValidRating(overallRating) ||
          !isValidRating(technicalSkill) ||
          !isValidRating(communication) ||
          !isValidRating(timeliness) ||
          !isValidRating(professionalism)
      ) {
        return { error: "ERR-INVALID-RATING" }
      }
      
      const reviewId = nextReviewId++
      contractState.serviceQualityReviews.set(reviewId, {
        serviceId,
        reviewer: sender,
        technician,
        serviceProvider,
        overallRating,
        technicalSkill,
        communication,
        timeliness,
        professionalism,
        reviewText,
        reviewDate: mockBlockHeight,
        isVerified: false,
      })
      
      // Update technician performance
      const perf = contractState.technicianPerformance.get(technician)
      if (perf) {
        const newTotalReviews = perf.totalReviews + 1
        const newTotalServices = perf.totalServices + 1
        const currentAvg = perf.averageRating
        const newAverage = Math.floor((currentAvg * perf.totalReviews + overallRating) / newTotalReviews)
        
        perf.totalServices = newTotalServices
        perf.totalReviews = newTotalReviews
        perf.averageRating = newAverage
        perf.lastUpdated = mockBlockHeight
        perf.performanceTrend = newAverage > currentAvg ? "improving" : newAverage < currentAvg ? "declining" : "stable"
        contractState.technicianPerformance.set(technician, perf)
      }
      
      return { success: reviewId }
    },
    
    recordTrainingCompletion: (
        technician,
        trainingId,
        trainingType,
        scoreAchieved,
        certificateHash,
        creditsEarned,
        expiryDate,
        sender,
    ) => {
      const authority = contractState.certificationAuthorities.get(sender)
      if (!authority || !authority.isActive) return { error: "ERR-NOT-AUTHORIZED" }
      if (!trainingType || trainingType.length === 0) return { error: "ERR-INVALID-INPUT" }
      if (scoreAchieved > 100) return { error: "ERR-INVALID-INPUT" }
      
      contractState.technicianTrainingRecords.set(`${technician}-${trainingId}`, {
        trainingType,
        trainingProvider: sender,
        completionDate: mockBlockHeight,
        scoreAchieved,
        certificateHash,
        creditsEarned,
        expiryDate,
      })
      
      return { success: true }
    },
    
    issuePerformanceWarning: (technician, reason, sender) => {
      const authority = contractState.certificationAuthorities.get(sender)
      if (!authority || !authority.isActive) return { error: "ERR-NOT-AUTHORIZED" }
      if (!reason || reason.length <= 10) return { error: "ERR-INVALID-INPUT" }
      
      const perf = contractState.technicianPerformance.get(technician)
      if (!perf) return { error: "ERR-TECHNICIAN-NOT-FOUND" }
      
      perf.warningCount += 1
      perf.lastUpdated = mockBlockHeight
      contractState.technicianPerformance.set(technician, perf)
      
      return { success: true }
    },
    
    issueCommendation: (technician, reason, sender) => {
      const authority = contractState.certificationAuthorities.get(sender)
      if (!authority || !authority.isActive) return { error: "ERR-NOT-AUTHORIZED" }
      if (!reason || reason.length <= 10) return { error: "ERR-INVALID-INPUT" }
      
      const perf = contractState.technicianPerformance.get(technician)
      if (!perf) return { error: "ERR-TECHNICIAN-NOT-FOUND" }
      
      perf.commendationCount += 1
      perf.lastUpdated = mockBlockHeight
      contractState.technicianPerformance.set(technician, perf)
      
      return { success: true }
    },
    
    suspendCertification: (technician, reason, sender) => {
      const cert = contractState.technicianCertifications.get(technician)
      if (!cert) return { error: "ERR-TECHNICIAN-NOT-FOUND" }
      if (sender !== "CONTRACT-OWNER" && sender !== cert.certifyingAuthority) {
        return { error: "ERR-NOT-AUTHORIZED" }
      }
      
      cert.isActive = false
      contractState.technicianCertifications.set(technician, cert)
      
      return { success: true }
    },
  }
  
  describe("Certification Authority Registration", () => {
    it("should register certification authority successfully", () => {
      const result = mockContract.registerCertificationAuthority(
          "authority1",
          "Auto Certification Board",
          4,
          ["engine", "brakes"],
          "CONTRACT-OWNER",
      )
      expect(result.success).toBe(true)
      
      const authority = contractState.certificationAuthorities.get("authority1")
      expect(authority.organizationName).toBe("Auto Certification Board")
      expect(authority.accreditationLevel).toBe(4)
      expect(authority.isActive).toBe(true)
    })
    
    it("should reject unauthorized registration", () => {
      const result = mockContract.registerCertificationAuthority(
          "authority1",
          "Auto Certification Board",
          4,
          ["engine"],
          "unauthorized",
      )
      expect(result.error).toBe("ERR-NOT-AUTHORIZED")
    })
    
    it("should reject invalid organization name", () => {
      const result = mockContract.registerCertificationAuthority("authority1", "", 4, ["engine"], "CONTRACT-OWNER")
      expect(result.error).toBe("ERR-INVALID-INPUT")
    })
    
    it("should reject invalid accreditation level", () => {
      const result = mockContract.registerCertificationAuthority(
          "authority1",
          "Auto Certification Board",
          6,
          ["engine"],
          "CONTRACT-OWNER",
      )
      expect(result.error).toBe("ERR-INVALID-INPUT")
    })
  })
  
  describe("Technician Certification", () => {
    beforeEach(() => {
      mockContract.registerCertificationAuthority(
          "authority1",
          "Auto Certification Board",
          4,
          ["engine", "brakes"],
          "CONTRACT-OWNER",
      )
    })
    
    it("should issue certification successfully", () => {
      const result = mockContract.issueCertification("tech1", 3, ["engine", "brakes"], 85, "authority1")
      expect(result.success).toBe(true)
      
      const cert = contractState.technicianCertifications.get("tech1")
      expect(cert.certificationLevel).toBe(3)
      expect(cert.totalScore).toBe(85)
      expect(cert.isActive).toBe(true)
      
      const perf = contractState.technicianPerformance.get("tech1")
      expect(perf.performanceTrend).toBe("new")
      expect(perf.totalServices).toBe(0)
    })
    
    it("should reject unauthorized certification", () => {
      const result = mockContract.issueCertification("tech1", 3, ["engine"], 85, "unauthorized")
      expect(result.error).toBe("ERR-NOT-AUTHORIZED")
    })
    
    it("should reject low certification score", () => {
      const result = mockContract.issueCertification("tech1", 3, ["engine"], 60, "authority1")
      expect(result.error).toBe("ERR-INVALID-CERTIFICATION")
    })
    
    it("should reject invalid certification level", () => {
      const result = mockContract.issueCertification("tech1", 6, ["engine"], 85, "authority1")
      expect(result.error).toBe("ERR-INVALID-INPUT")
    })
  })
  
  describe("Certification Renewal", () => {
    beforeEach(() => {
      mockContract.registerCertificationAuthority(
          "authority1",
          "Auto Certification Board",
          4,
          ["engine"],
          "CONTRACT-OWNER",
      )
      mockContract.issueCertification("tech1", 3, ["engine"], 85, "authority1")
    })
    
    it("should renew certification successfully", () => {
      const result = mockContract.renewCertification("tech1", 90, ["transmission"], "authority1")
      expect(result.success).toBe(true)
      
      const cert = contractState.technicianCertifications.get("tech1")
      expect(cert.totalScore).toBe(90)
      expect(cert.renewalCount).toBe(1)
    })
    
    it("should reject renewal with low score", () => {
      const result = mockContract.renewCertification("tech1", 65, [], "authority1")
      expect(result.error).toBe("ERR-INVALID-CERTIFICATION")
    })
    
    it("should reject renewal of non-existent technician", () => {
      const result = mockContract.renewCertification("nonexistent", 90, [], "authority1")
      expect(result.error).toBe("ERR-TECHNICIAN-NOT-FOUND")
    })
  })
  
  describe("Quality Review Submission", () => {
    beforeEach(() => {
      mockContract.registerCertificationAuthority(
          "authority1",
          "Auto Certification Board",
          4,
          ["engine"],
          "CONTRACT-OWNER",
      )
      mockContract.issueCertification("tech1", 3, ["engine"], 85, "authority1")
    })
    
    it("should submit quality review successfully", () => {
      const result = mockContract.submitQualityReview(
          1,
          "tech1",
          "provider1",
          8,
          9,
          7,
          8,
          9,
          "Excellent service",
          "customer1",
      )
      expect(result.success).toBe(1)
      
      const review = contractState.serviceQualityReviews.get(1)
      expect(review.overallRating).toBe(8)
      expect(review.technician).toBe("tech1")
      expect(review.isVerified).toBe(false)
      
      const perf = contractState.technicianPerformance.get("tech1")
      expect(perf.totalReviews).toBe(1)
      expect(perf.averageRating).toBe(8)
    })
    
    it("should reject invalid ratings", () => {
      const result = mockContract.submitQualityReview(
          1,
          "tech1",
          "provider1",
          11,
          9,
          7,
          8,
          9,
          "Good service",
          "customer1",
      )
      expect(result.error).toBe("ERR-INVALID-RATING")
    })
    
    it("should reject zero ratings", () => {
      const result = mockContract.submitQualityReview(
          1,
          "tech1",
          "provider1",
          0,
          9,
          7,
          8,
          9,
          "Good service",
          "customer1",
      )
      expect(result.error).toBe("ERR-INVALID-RATING")
    })
  })
  
  describe("Training Record Management", () => {
    beforeEach(() => {
      mockContract.registerCertificationAuthority(
          "authority1",
          "Auto Certification Board",
          4,
          ["engine"],
          "CONTRACT-OWNER",
      )
    })
    
    it("should record training completion successfully", () => {
      const result = mockContract.recordTrainingCompletion(
          "tech1",
          1,
          "Advanced Engine Diagnostics",
          92,
          "cert-hash",
          10,
          2000,
          "authority1",
      )
      expect(result.success).toBe(true)
      
      const training = contractState.technicianTrainingRecords.get("tech1-1")
      expect(training.trainingType).toBe("Advanced Engine Diagnostics")
      expect(training.scoreAchieved).toBe(92)
      expect(training.creditsEarned).toBe(10)
    })
    
    it("should reject unauthorized training record", () => {
      const result = mockContract.recordTrainingCompletion(
          "tech1",
          1,
          "Advanced Engine Diagnostics",
          92,
          "cert-hash",
          10,
          2000,
          "unauthorized",
      )
      expect(result.error).toBe("ERR-NOT-AUTHORIZED")
    })
    
    it("should reject invalid training type", () => {
      const result = mockContract.recordTrainingCompletion("tech1", 1, "", 92, "cert-hash", 10, 2000, "authority1")
      expect(result.error).toBe("ERR-INVALID-INPUT")
    })
    
    it("should reject invalid score", () => {
      const result = mockContract.recordTrainingCompletion(
          "tech1",
          1,
          "Advanced Engine Diagnostics",
          150,
          "cert-hash",
          10,
          2000,
          "authority1",
      )
      expect(result.error).toBe("ERR-INVALID-INPUT")
    })
  })
  
  describe("Performance Management", () => {
    beforeEach(() => {
      mockContract.registerCertificationAuthority(
          "authority1",
          "Auto Certification Board",
          4,
          ["engine"],
          "CONTRACT-OWNER",
      )
      mockContract.issueCertification("tech1", 3, ["engine"], 85, "authority1")
    })
    
    it("should issue performance warning successfully", () => {
      const result = mockContract.issuePerformanceWarning(
          "tech1",
          "Multiple customer complaints about work quality",
          "authority1",
      )
      expect(result.success).toBe(true)
      
      const perf = contractState.technicianPerformance.get("tech1")
      expect(perf.warningCount).toBe(1)
    })
    
    it("should issue commendation successfully", () => {
      const result = mockContract.issueCommendation(
          "tech1",
          "Exceptional customer service and technical expertise",
          "authority1",
      )
      expect(result.success).toBe(true)
      
      const perf = contractState.technicianPerformance.get("tech1")
      expect(perf.commendationCount).toBe(1)
    })
    
    it("should reject warning with insufficient reason", () => {
      const result = mockContract.issuePerformanceWarning("tech1", "Bad", "authority1")
      expect(result.error).toBe("ERR-INVALID-INPUT")
    })
    
    it("should reject unauthorized warning", () => {
      const result = mockContract.issuePerformanceWarning("tech1", "Multiple customer complaints", "unauthorized")
      expect(result.error).toBe("ERR-NOT-AUTHORIZED")
    })
  })
  
  describe("Certification Suspension", () => {
    beforeEach(() => {
      mockContract.registerCertificationAuthority(
          "authority1",
          "Auto Certification Board",
          4,
          ["engine"],
          "CONTRACT-OWNER",
      )
      mockContract.issueCertification("tech1", 3, ["engine"], 85, "authority1")
    })
    
    it("should suspend certification by contract owner", () => {
      const result = mockContract.suspendCertification("tech1", "Safety violation", "CONTRACT-OWNER")
      expect(result.success).toBe(true)
      
      const cert = contractState.technicianCertifications.get("tech1")
      expect(cert.isActive).toBe(false)
    })
    
    it("should suspend certification by certifying authority", () => {
      const result = mockContract.suspendCertification("tech1", "Failed recertification", "authority1")
      expect(result.success).toBe(true)
      
      const cert = contractState.technicianCertifications.get("tech1")
      expect(cert.isActive).toBe(false)
    })
    
    it("should reject unauthorized suspension", () => {
      const result = mockContract.suspendCertification("tech1", "Unauthorized suspension", "unauthorized")
      expect(result.error).toBe("ERR-NOT-AUTHORIZED")
    })
    
    it("should reject suspension of non-existent technician", () => {
      const result = mockContract.suspendCertification("nonexistent", "Does not exist", "CONTRACT-OWNER")
      expect(result.error).toBe("ERR-TECHNICIAN-NOT-FOUND")
    })
  })
})
