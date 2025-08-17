;; Quality Assurance Contract
;; Manages technician certifications, service quality ratings, and performance metrics

;; Constants
(define-constant CONTRACT-OWNER tx-sender)
(define-constant ERR-NOT-AUTHORIZED (err u400))
(define-constant ERR-TECHNICIAN-NOT-FOUND (err u401))
(define-constant ERR-INVALID-INPUT (err u402))
(define-constant ERR-INVALID-RATING (err u403))
(define-constant ERR-CERTIFICATION-EXPIRED (err u404))
(define-constant ERR-ALREADY-RATED (err u405))
(define-constant ERR-INVALID-CERTIFICATION (err u406))

;; Data Variables
(define-data-var next-review-id uint u1)
(define-data-var min-certification-score uint u70) ;; Minimum score for certification
(define-data-var certification-validity-period uint u31536000) ;; 1 year in blocks

;; Data Maps
(define-map technician-certifications
  { technician: principal }
  {
    certification-level: uint,
    specializations: (list 10 (string-ascii 30)),
    certification-date: uint,
    expiry-date: uint,
    certifying-authority: principal,
    total-score: uint,
    is-active: bool,
    renewal-count: uint
  }
)

(define-map service-quality-reviews
  { review-id: uint }
  {
    service-id: uint,
    reviewer: principal,
    technician: principal,
    service-provider: principal,
    overall-rating: uint,
    technical-skill: uint,
    communication: uint,
    timeliness: uint,
    professionalism: uint,
    review-text: (optional (string-ascii 500)),
    review-date: uint,
    is-verified: bool
  }
)

(define-map technician-performance
  { technician: principal }
  {
    total-services: uint,
    average-rating: uint,
    total-reviews: uint,
    specialization-scores: (list 10 { specialization: (string-ascii 30), score: uint }),
    last-updated: uint,
    performance-trend: (string-ascii 20),
    warning-count: uint,
    commendation-count: uint
  }
)

(define-map quality-standards
  { standard-id: (string-ascii 50) }
  {
    standard-name: (string-ascii 100),
    description: (string-ascii 500),
    minimum-score: uint,
    category: (string-ascii 30),
    is-mandatory: bool,
    created-by: principal,
    created-at: uint
  }
)

(define-map certification-authorities
  { authority: principal }
  {
    organization-name: (string-ascii 100),
    accreditation-level: uint,
    authorized-specializations: (list 10 (string-ascii 30)),
    is-active: bool,
    registered-at: uint
  }
)

(define-map technician-training-records
  { technician: principal, training-id: uint }
  {
    training-type: (string-ascii 50),
    training-provider: principal,
    completion-date: uint,
    score-achieved: uint,
    certificate-hash: (buff 32),
    credits-earned: uint,
    expiry-date: (optional uint)
  }
)

;; Private Functions
(define-private (is-valid-rating (rating uint))
  (and (>= rating u1) (<= rating u10))
)

(define-private (is-authorized-certifier (certifier principal))
  (match (map-get? certification-authorities { authority: certifier })
    authority-data (get is-active authority-data)
    false
  )
)

(define-private (calculate-average-rating (total-score uint) (review-count uint))
  (if (> review-count u0)
    (/ total-score review-count)
    u0
  )
)

(define-private (is-certification-valid (technician principal))
  (match (map-get? technician-certifications { technician: technician })
    cert-data (and
      (get is-active cert-data)
      (> (get expiry-date cert-data) block-height)
    )
    false
  )
)

(define-private (calculate-performance-trend (current-avg uint) (previous-avg uint))
  (if (> current-avg previous-avg)
    "improving"
    (if (< current-avg previous-avg)
      "declining"
      "stable"
    )
  )
)

;; Public Functions

;; Register certification authority
(define-public (register-certification-authority
  (authority principal)
  (organization-name (string-ascii 100))
  (accreditation-level uint)
  (authorized-specializations (list 10 (string-ascii 30)))
)
  (begin
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    (asserts! (> (len organization-name) u0) ERR-INVALID-INPUT)
    (asserts! (<= accreditation-level u5) ERR-INVALID-INPUT)

    (ok (map-set certification-authorities
      { authority: authority }
      {
        organization-name: organization-name,
        accreditation-level: accreditation-level,
        authorized-specializations: authorized-specializations,
        is-active: true,
        registered-at: block-height
      }
    ))
  )
)

;; Issue technician certification
(define-public (issue-certification
  (technician principal)
  (certification-level uint)
  (specializations (list 10 (string-ascii 30)))
  (total-score uint)
)
  (begin
    (asserts! (is-authorized-certifier tx-sender) ERR-NOT-AUTHORIZED)
    (asserts! (<= certification-level u5) ERR-INVALID-INPUT)
    (asserts! (>= total-score (var-get min-certification-score)) ERR-INVALID-CERTIFICATION)

    (let ((expiry-date (+ block-height (var-get certification-validity-period))))
      (map-set technician-certifications
        { technician: technician }
        {
          certification-level: certification-level,
          specializations: specializations,
          certification-date: block-height,
          expiry-date: expiry-date,
          certifying-authority: tx-sender,
          total-score: total-score,
          is-active: true,
          renewal-count: u0
        }
      )

      ;; Initialize performance record
      (map-set technician-performance
        { technician: technician }
        {
          total-services: u0,
          average-rating: u0,
          total-reviews: u0,
          specialization-scores: (list),
          last-updated: block-height,
          performance-trend: "new",
          warning-count: u0,
          commendation-count: u0
        }
      )

      (ok true)
    )
  )
)

;; Renew technician certification
(define-public (renew-certification
  (technician principal)
  (new-total-score uint)
  (additional-specializations (list 5 (string-ascii 30)))
)
  (let ((cert-data (unwrap! (map-get? technician-certifications { technician: technician }) ERR-TECHNICIAN-NOT-FOUND)))
    (begin
      (asserts! (is-authorized-certifier tx-sender) ERR-NOT-AUTHORIZED)
      (asserts! (>= new-total-score (var-get min-certification-score)) ERR-INVALID-CERTIFICATION)

      (let ((new-expiry (+ block-height (var-get certification-validity-period))))
        (map-set technician-certifications
          { technician: technician }
          (merge cert-data {
            certification-date: block-height,
            expiry-date: new-expiry,
            total-score: new-total-score,
            renewal-count: (+ (get renewal-count cert-data) u1)
          })
        )
      )

      (ok true)
    )
  )
)

;; Submit service quality review
(define-public (submit-quality-review
  (service-id uint)
  (technician principal)
  (service-provider principal)
  (overall-rating uint)
  (technical-skill uint)
  (communication uint)
  (timeliness uint)
  (professionalism uint)
  (review-text (optional (string-ascii 500)))
)
  (let ((review-id (var-get next-review-id)))
    (begin
      (asserts! (is-valid-rating overall-rating) ERR-INVALID-RATING)
      (asserts! (is-valid-rating technical-skill) ERR-INVALID-RATING)
      (asserts! (is-valid-rating communication) ERR-INVALID-RATING)
      (asserts! (is-valid-rating timeliness) ERR-INVALID-RATING)
      (asserts! (is-valid-rating professionalism) ERR-INVALID-RATING)

      ;; Create review record
      (map-set service-quality-reviews
        { review-id: review-id }
        {
          service-id: service-id,
          reviewer: tx-sender,
          technician: technician,
          service-provider: service-provider,
          overall-rating: overall-rating,
          technical-skill: technical-skill,
          communication: communication,
          timeliness: timeliness,
          professionalism: professionalism,
          review-text: review-text,
          review-date: block-height,
          is-verified: false
        }
      )

      ;; Update technician performance
      (match (map-get? technician-performance { technician: technician })
        perf-data (let ((new-total-reviews (+ (get total-reviews perf-data) u1))
                       (new-total-services (+ (get total-services perf-data) u1))
                       (current-avg (get average-rating perf-data)))
                    (map-set technician-performance
                      { technician: technician }
                      (merge perf-data {
                        total-services: new-total-services,
                        total-reviews: new-total-reviews,
                        average-rating: (calculate-average-rating
                          (+ (* current-avg (get total-reviews perf-data)) overall-rating)
                          new-total-reviews),
                        last-updated: block-height,
                        performance-trend: (calculate-performance-trend overall-rating current-avg)
                      })
                    ))
        false ;; Performance record doesn't exist
      )

      (var-set next-review-id (+ review-id u1))
      (ok review-id)
    )
  )
)

;; Record training completion
(define-public (record-training-completion
  (technician principal)
  (training-id uint)
  (training-type (string-ascii 50))
  (score-achieved uint)
  (certificate-hash (buff 32))
  (credits-earned uint)
  (expiry-date (optional uint))
)
  (begin
    (asserts! (is-authorized-certifier tx-sender) ERR-NOT-AUTHORIZED)
    (asserts! (> (len training-type) u0) ERR-INVALID-INPUT)
    (asserts! (<= score-achieved u100) ERR-INVALID-INPUT)

    (ok (map-set technician-training-records
      { technician: technician, training-id: training-id }
      {
        training-type: training-type,
        training-provider: tx-sender,
        completion-date: block-height,
        score-achieved: score-achieved,
        certificate-hash: certificate-hash,
        credits-earned: credits-earned,
        expiry-date: expiry-date
      }
    ))
  )
)

;; Issue performance warning
(define-public (issue-performance-warning (technician principal) (reason (string-ascii 200)))
  (let ((perf-data (unwrap! (map-get? technician-performance { technician: technician }) ERR-TECHNICIAN-NOT-FOUND)))
    (begin
      (asserts! (is-authorized-certifier tx-sender) ERR-NOT-AUTHORIZED)
      (asserts! (> (len reason) u10) ERR-INVALID-INPUT)

      (map-set technician-performance
        { technician: technician }
        (merge perf-data {
          warning-count: (+ (get warning-count perf-data) u1),
          last-updated: block-height
        })
      )

      (ok true)
    )
  )
)

;; Issue commendation
(define-public (issue-commendation (technician principal) (reason (string-ascii 200)))
  (let ((perf-data (unwrap! (map-get? technician-performance { technician: technician }) ERR-TECHNICIAN-NOT-FOUND)))
    (begin
      (asserts! (is-authorized-certifier tx-sender) ERR-NOT-AUTHORIZED)
      (asserts! (> (len reason) u10) ERR-INVALID-INPUT)

      (map-set technician-performance
        { technician: technician }
        (merge perf-data {
          commendation-count: (+ (get commendation-count perf-data) u1),
          last-updated: block-height
        })
      )

      (ok true)
    )
  )
)

;; Read-only Functions

;; Get technician certification
(define-read-only (get-technician-certification (technician principal))
  (map-get? technician-certifications { technician: technician })
)

;; Get service quality review
(define-read-only (get-quality-review (review-id uint))
  (map-get? service-quality-reviews { review-id: review-id })
)

;; Get technician performance
(define-read-only (get-technician-performance (technician principal))
  (map-get? technician-performance { technician: technician })
)

;; Get certification authority
(define-read-only (get-certification-authority (authority principal))
  (map-get? certification-authorities { authority: authority })
)

;; Get training record
(define-read-only (get-training-record (technician principal) (training-id uint))
  (map-get? technician-training-records { technician: technician, training-id: training-id })
)

;; Check if technician is certified
(define-read-only (is-technician-certified (technician principal))
  (is-certification-valid technician)
)

;; Get quality standard
(define-read-only (get-quality-standard (standard-id (string-ascii 50)))
  (map-get? quality-standards { standard-id: standard-id })
)

;; Administrative Functions

;; Suspend technician certification
(define-public (suspend-certification (technician principal) (reason (string-ascii 200)))
  (let ((cert-data (unwrap! (map-get? technician-certifications { technician: technician }) ERR-TECHNICIAN-NOT-FOUND)))
    (begin
      (asserts! (or
        (is-eq tx-sender CONTRACT-OWNER)
        (is-eq tx-sender (get certifying-authority cert-data))
      ) ERR-NOT-AUTHORIZED)

      (map-set technician-certifications
        { technician: technician }
        (merge cert-data { is-active: false })
      )

      (ok true)
    )
  )
)

;; Update minimum certification score
(define-public (update-min-certification-score (new-score uint))
  (begin
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    (asserts! (<= new-score u100) ERR-INVALID-INPUT)

    (var-set min-certification-score new-score)
    (ok true)
  )
)
