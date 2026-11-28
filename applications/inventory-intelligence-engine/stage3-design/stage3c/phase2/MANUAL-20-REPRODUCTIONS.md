# 20 shadow figures reproduced by hand (generated 2026-11-28)

Synthetic and demonstration data only. Each row: the documented rule worked through with this script's own arithmetic, compared with CGEngine.shadow() (tolerance 1e-6 relative).

**Result: 20 of 20 items reproduced exactly.**

| # | Item | Kind | Working | Engine | By hand | Match |
|---|---|---|---|---|---|---|
| 1 | FG001 | regular (Fast & steady, mean) | L = 2.67 / 30.42 = 0.0877 months; K = 1; lead-time demand = 7.649; 8 earlier errors, RMS 3.644; fill-rate k -1.133 vs 1.65 -> safety stock 6.013 | ltDemand 7.6493, ss 6.0131, rop 13.6624, order 0 | ltDemand 7.6493, ss 6.0131, rop 13.6624, order 0 | yes |
| 2 | FG002 | regular (Fast & steady, mean) | L = 2.33 / 30.42 = 0.0767 months; K = 1; lead-time demand = 11.603; 8 earlier errors, RMS 6.976; fill-rate k -1.001 vs 1.65 -> safety stock 11.511 | ltDemand 11.6027, ss 11.5112, rop 23.1139, order 0 | ltDemand 11.6027, ss 11.5112, rop 23.1139, order 0 | yes |
| 3 | FG003 | regular (Fast & steady, wma3) | L = 3.67 / 30.42 = 0.1205 months; K = 1; lead-time demand = 31.162; 8 earlier errors, RMS 12.023; fill-rate k -0.990 vs 1.65 -> safety stock 19.839 | ltDemand 31.1616, ss 19.8386, rop 51.0002, order 310 | ltDemand 31.1616, ss 19.8386, rop 51.0002, order 310 | yes |
| 4 | FG005 | regular (Fast & steady, mean) | L = 2.67 / 30.42 = 0.0877 months; K = 1; lead-time demand = 3.887; 8 earlier errors, RMS 2.176; fill-rate k -0.922 vs 1.65 -> safety stock 3.591 | ltDemand 3.8868, ss 3.5908, rop 7.4776, order 0 | ltDemand 3.8868, ss 3.5908, rop 7.4776, order 0 | yes |
| 5 | FG008 | regular (Fast & steady, ma3) | L = 4.33 / 30.42 = 0.1425 months; K = 1; lead-time demand = 25.026; 8 earlier errors, RMS 5.962; fill-rate k -1.440 vs 1.65 -> safety stock 9.838 | ltDemand 25.0265, ss 9.8381, rop 34.8646, order 0 | ltDemand 25.0265, ss 9.8381, rop 34.8646, order 0 | yes |
| 6 | FG009 | regular (Fast & steady, wma3) | L = 7.00 / 30.42 = 0.2301 months; K = 1; lead-time demand = 14.921; 8 earlier errors, RMS 4.547; fill-rate k -0.522 vs 1.65 -> safety stock 7.503 | ltDemand 14.9205, ss 7.5033, rop 22.4239, order 0 | ltDemand 14.9205, ss 7.5033, rop 22.4239, order 0 | yes |
| 7 | RM001 | raw material | 3 orders, own spread 1.000 days, weight 0.333, pooled 4.355 (supplier) -> spread 3.237; usage 386.38/month, usage SD 47.528, L 1.2115 | ltSpread 3.2365, ss 109.7832, rop 577.8878, order 965 | ltSpread 3.2365, ss 109.7832, rop 577.8878, order 965 | yes |
| 8 | RM002 | raw material | 3 orders, own spread 1.528 days, weight 0.333, pooled 2.889 (supplier) -> spread 2.435; usage 515.63/month, usage SD 54.114, L 0.3710 | ltSpread 2.4351, ss 87.1632, rop 278.4802, order 648 | ltSpread 2.4351, ss 87.1632, rop 278.4802, order 648 | yes |
| 9 | RM003 | raw material | 3 orders, own spread 1.000 days, weight 0.333, pooled 4.736 (supplier) -> spread 3.491; usage 499.89/month, usage SD 71.476, L 0.6497 | ltSpread 3.4908, ss 134.1544, rop 458.9367, order 854 | ltSpread 3.4908, ss 134.1544, rop 458.9367, order 854 | yes |
| 10 | L0161 | variable (mean) | L 0.2301, K 1; lead-time demand 94.196; RMS error 481.392; empirical floor 305.737 from 24 windows -> safety stock 794.296 | ltDemand 94.1963, ss 794.2961, rop 888.4925 | ltDemand 94.1963, ss 794.2961, rop 888.4925 | yes |
| 11 | L0162 | variable (trend) | L 0.2301, K 1; lead-time demand 106.216; RMS error 416.729; empirical floor 183.442 from 24 windows -> safety stock 687.603 | ltDemand 106.2159, ss 687.6029, rop 793.8188 | ltDemand 106.2159, ss 687.6029, rop 793.8188 | yes |
| 12 | L0163 | variable (ma6) | L 0.2301, K 1; lead-time demand 16.225; RMS error 22.964; empirical floor 44.967 from 24 windows -> safety stock 37.891 | ltDemand 16.2247, ss 37.8912, rop 54.1159 | ltDemand 16.2247, ss 37.8912, rop 54.1159 | yes |
| 13 | L0201 | occasional (ma3) | L 0.2301; mean lead-time demand 4.526; 1,000 bootstrap totals from the last 24 months; 95th percentile 8.515; shortage rule 3.862 -> reorder point 8.515 | ltDemand 4.526, ss 3.989, rop 8.5151 | ltDemand 4.526, ss 3.989, rop 8.5151 | yes |
| 14 | L0202 | occasional (mean) | L 0.2301; mean lead-time demand 2.161; 1,000 bootstrap totals from the last 24 months; 95th percentile 8.285; shortage rule 5.314 -> reorder point 8.285 | ltDemand 2.1607, ss 6.1242, rop 8.2849 | ltDemand 2.1607, ss 6.1242, rop 8.2849 | yes |
| 15 | L0203 | occasional (wma3) | L 0.2301; mean lead-time demand 0.000; 1,000 bootstrap totals from the last 24 months; 95th percentile 4.142; shortage rule 6.444 -> reorder point 6.444 | ltDemand 0, ss 6.4438, rop 6.4438 | ltDemand 0, ss 6.4438, rop 6.4438 | yes |
| 16 | L0204 | occasional (mean) | L 0.2301; mean lead-time demand 3.414; 1,000 bootstrap totals from the last 24 months; 95th percentile 9.896; shortage rule 5.483 -> reorder point 9.896 | ltDemand 3.4137, ss 6.4822, rop 9.8959 | ltDemand 3.4137, ss 6.4822, rop 9.8959 | yes |
| 17 | L0401 | new | last 3 months with sales average 210.000; x L 0.2301; no safety stock | ltDemand 48.3288, ss 0, rop 48.3288 | ltDemand 48.3288, ss 0, rop 48.3288 | yes |
| 18 | L0402 | new | last 3 months with sales average 22.000; x L 0.2301; no safety stock | ltDemand 5.063, ss 0, rop 5.063 | ltDemand 5.063, ss 0, rop 5.063 | yes |
| 19 | L0279 | fading | approved forecast 2.583/month x L 0.2301; no safety stock, no order | ltDemand 0.5945, ss 0, order 0 | ltDemand 0.5945, ss 0, order 0 | yes |
| 20 | L0441 | fading | approved forecast 101.361/month x L 0.2301; no safety stock, no order | ltDemand 23.3269, ss 0, order 0 | ltDemand 23.3269, ss 0, order 0 | yes |
