-- D71: the first part of Long-term memory is named "Long-term memory", no longer "Notebook". Only the
-- default part that still has the old name is renamed; a name the person chose stays.
UPDATE "memories" SET "name" = 'Long-term memory' WHERE "layer" = 'long' AND "is_default" = true AND "name" = 'Notebook';
