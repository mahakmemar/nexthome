-- Existing rows already identify one browser per ad. Remove repeat guest views
-- while preserving the audience records, visit timestamps and account history.
UPDATE "AdView" SET "views" = 1 WHERE "userId" IS NULL;
