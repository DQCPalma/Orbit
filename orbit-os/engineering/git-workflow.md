# Git Workflow

**Version:** 1.0  
**Status:** Architectural

## Principle

Git history is a record of intentional, reviewable changes. Keep commits focused, descriptive, and free of secrets or generated noise.

## Changes

Begin from an up-to-date production branch, use a short-lived branch, and separate unrelated work. Rebase or merge according to repository policy without rewriting shared history unexpectedly.

## Commits

Commit messages describe the outcome in imperative language. Each commit should build and test where practical, making review, rollback, and diagnosis easier.

## Safety

Never force-push protected branches, bypass required checks, or commit credentials. Recovery uses non-destructive Git operations unless explicit coordination permits otherwise.
