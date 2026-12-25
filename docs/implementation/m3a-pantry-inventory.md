# M3a — private pantry inventory

M3a records items the signed-in athlete already has at home. Each record has a required name (up to 120 characters), optional athlete-entered quantity text (up to 80 characters), a pantry/fridge/freezer location, and an optional package use-by date. A missing package date is stored as `NULL` and displayed as “No package date recorded.” The app does not estimate shelf life, assess food safety, or make health claims.

## Setup and verification

Apply `supabase/migrations/20261226000100_m3a_pantry_inventory.sql` after the existing M2 migration. The table is protected by owner RLS and authenticated users receive only CRUD table grants. `supabase/tests/database/pantry.test.sql` uses two synthetic users to verify ownership, including cross-account read and forged-owner insert denial.

With the public Supabase URL and publishable key configured as described in the root README, sign in and open Nutrition. Add a pantry item, leave the date blank, edit it to include a package date, and delete it after the confirmation prompt. A failed save leaves entered fields intact. Without backend configuration, Nutrition reports that the demo contains no recorded items; it does not fabricate sample foods.

This slice does not include menu import, recommendations, shopping suggestions, consumption logs, images, or AI processing.
