#!/bin/sh
set -e
cd "C:/Users/Bliad/Documents/GitHub/IVALORA-GADGET"
docker cp scripts/local-stack/tools/seed-local-products.sql supabase_db_mreqldvlkkedcgyxcaon:/tmp/seed.sql
docker exec supabase_db_mreqldvlkkedcgyxcaon psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/seed.sql
