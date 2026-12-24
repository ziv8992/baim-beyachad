-- 8 test packages for stage 4 (is_test = true). Prices are made up, for testing the
-- matching only, and are never shown as real prices. Stage 5 deletes them:
--   delete from public.packages where is_test;
insert into public.packages (destination, country, depart_date, return_date, flight_price, hotel_price, price_checked_at, is_test) values
('אתונה','יוון','2027-05-02','2027-05-06',900,1300,'2026-12-24',true),
('אתונה','יוון','2027-05-01','2027-05-05',850,1250,'2026-12-24',true),
('רודוס','יוון','2027-05-10','2027-05-15',1100,1700,'2026-12-24',true),
('לרנקה','קפריסין','2027-05-03','2027-05-06',500,900,'2026-12-24',true),
('בודפשט','הונגריה','2027-05-20','2027-05-24',800,1000,'2026-12-24',true),
('רומא','איטליה','2027-06-03','2027-06-07',1200,1600,'2026-12-24',true),
('פראג','צ''כיה','2027-06-10','2027-06-14',950,1150,'2026-12-24',true),
('ברצלונה','ספרד','2027-07-01','2027-07-06',1400,2000,'2026-12-24',true);
