# Data

| What | Source | Licence | Years |
|---|---|---|---|
| District area, production, yield by season | DES and UPAg, Ministry of Agriculture, [India Data Portal](https://ckandev.indiadataportal.com/dataset/area-production-yield-apy) | ODC-BY | 1997-98 to 2024-25 |
| Irrigated share by crop | [Land use statistics, India Data Portal](https://ckandev.indiadataportal.com/dataset/land-use-statistics) | ODC-BY | latest per district |
| Mandi prices | [Agmarknet, India Data Portal](https://ckandev.indiadataportal.com/dataset/agriculture-marketing) | ODC-BY | January 2021 to May 2026 |
| Cost of cultivation by state | [DES, India Data Portal](https://ckandev.indiadataportal.com/dataset/cost-of-cultivation) | ODC-BY | 2019-20 to 2021-22 used |
| MSP and cost, Kharif 2026-27 | [PIB 2260617](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2260617) | Government release | |
| MSP and cost, Rabi 2027-28 | [PIB 2316941](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2316941) | Government release | |
| Daily weather | [NASA POWER](https://power.larc.nasa.gov/), 0.5 x 0.625 degree cells | open | 1997 on |

## Known problems, and what we did
- **Rice** is recorded as milled rice. Farmers sell paddy, so yields are divided by 0.67 ([norm quoted by CAG, 2015](https://saiindia.gov.in/uploads/download_audit_report/2015/Union_Performance_Procurement_Milling_of_Paddy_Central_Pool_31_2015_chap_5.pdf)).
- **Cotton** is recorded as lint. Farmers sell seed cotton, so yields are divided by 0.36 ([ITMF, 2013](https://itmf.org/images/dl/reports/sc-travel-reports/SpinCom-Report-India-2013.pdf)). The cost survey suggests about 0.31, so our cotton yields are on the careful side.
- **Cotton units**: one file labels cotton as tonnes but holds bales of 170 kg. Comparing it with the other file over 2,437 district-years gives exactly 0.170, so it is corrected.
- **Rice after 2022** is only added where the two files agree on area within 5%: in some states one of them leaves out autumn and winter rice.
- **Costs**: states the survey does not visit get the all-India figure, and the app says so. The survey reports crops, not farms.
- **Coverage**: 655 districts with coordinates, 4,082 district and crop series. New districts have short records and get "less sure" or no forecast.
- ICRISAT's district database (named in the brief) ends in 2017, so the newer government series is used instead.
- **Cuddalore (Tamil Nadu) rabi groundnut is hidden** in the planner and My farm (owner's decision, 27 December 2026): the official records say 4 to 8 tonnes per hectare, about 2.7 times the national middle value. The app says "The official record for this crop looks wrong, so we don't show it". The data file is unchanged; the rule is `WRONG` in `api/predict.py`.
- **21 more records are far above the rest**: the middle harvest of their last five years on record is over 2.5 times the national middle value for that crop season (22 of 3,582 records with 500 ha or more, Cuddalore included). They may be real or mistakes, so the numbers stay, the app says "Harvest: not sure" and never "Safer choice". Smaller areas, which only My farm shows, follow the same rule.
  - Kharif maize: Tiruppur, Erode, Perambalur, Salem, Krishnagiri, Viluppuram, Tiruvannamalai, Theni, Thanjavur, Pudukkottai, Namakkal, Dindigul, Coimbatore, Dharmapuri, Tiruchirappalli (Tamil Nadu), Jagitial (Telangana)
  - Summer maize: Dakshin Dinajpur, Cooch Behar, Malda (West Bengal). Groundnut: Purba Medinipur, summer (West Bengal); Nellore, kharif (Andhra Pradesh)
  - Eight of the Tamil Nadu maize districts (Viluppuram, Tiruvannamalai, Theni, Thanjavur, Pudukkottai, Namakkal, Dindigul, Coimbatore) carry the very same figures for the last two years. That looks like one figure filled in for many districts, not eight separate measurements.

## Proof of the ODC-BY licence
Checked on 27 December 2026. The India Data Portal names "Open Data Commons Attribution License" as the licence of all four datasets above: on each dataset page beside "License" (for yields: https://ckandev.indiadataportal.com/dataset/area-production-yield-apy) and in the portal's own record, field `license_title` (https://ckandev.indiadataportal.com/api/3/action/package_show?id=area-production-yield-apy).
This is the portal's statement. The ministries' own terms were not checked separately.

## Watering
Crop water use, stage lengths, root depths and soil water: [FAO Irrigation and Drainage Paper 56](https://www.fao.org/4/x0490e/x0490e00.htm), tables 11, 12, 19 and 22. Mustard has no stage lengths there, so those of safflower are used. First wheat watering at crown root stage: [Department of Agriculture, Himachal Pradesh](https://agriculture.hp.gov.in/?p=16855). Daily water demand and rain: Open-Meteo.
