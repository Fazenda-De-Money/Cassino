.PHONY: staging-preflight staging-build staging-db-check staging-test staging-security-audit staging-backup-test staging-readiness

staging-preflight:
	./deploy/cais/validate.sh --preflight

staging-build:
	./deploy/cais/validate.sh --build

staging-db-check:
	./deploy/cais/validate.sh --db-check

staging-test:
	./deploy/cais/validate.sh --test

staging-security-audit:
	./deploy/cais/validate.sh --security-audit

staging-backup-test:
	./deploy/cais/validate.sh --backup-test

staging-readiness:
	./deploy/cais/validate.sh --readiness
