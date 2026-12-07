.PHONY: staging-preflight staging-build staging-db-check staging-test staging-security-audit staging-backup-test staging-readiness staging-cais-connect staging-cais-discover staging-cais-mcp-check staging-15a3-package-check staging-gates-review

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

staging-cais-connect:
	./deploy/cais/validate.sh --cais-connect

staging-cais-discover:
	./deploy/cais/validate.sh --cais-discover

staging-cais-mcp-check:
	./deploy/cais/validate.sh --cais-mcp-check

staging-15a3-package-check:
	./deploy/cais/validate.sh --package-15a3

staging-gates-review:
	./deploy/cais/validate.sh --gates-review
