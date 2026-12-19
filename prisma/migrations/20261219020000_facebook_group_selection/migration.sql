-- Remember each user's selected sharing communities without changing their saved groups.
ALTER TABLE "FacebookGroup" ADD COLUMN "isSelected" BOOLEAN NOT NULL DEFAULT false;
