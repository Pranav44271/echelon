# 1. Project Title
**Echelon**: Smart Hub-and-Spoke Inventory Balancing Planner

# 2. Chosen Vertical
**Industries** (inventory management and intelligent decision-making)

# 3. Problem Identified
In a hub-and-spoke network, one location often has excess stock while another is about to run out. Planners rebalance by gut feeling and ignore days of stock left, transit time and donor safety. This causes stockouts and idle overstock.

# 4. Target Audience
An Operations / Warehouse Network Manager overseeing 1 Central Hub and 4 Regional Spokes.

# 5. Proposed Solution
Echelon finds which location will run out first and suggests which location should send how many units. It flags emergency transfers and raises an external restock alert for shortages internal stock cannot cover. It uses physical units and days only, with no money values.

# 6. Approach and Logic
- **Days left** = stock / daily demand.
- **Status:** CRITICAL (stock <= critical level or days left <= 1.5), LOW (stock < min), SURPLUS (stock > max; Hub: stock > min), otherwise OK.
- **Urgency (0-100)** is higher when fewer days of stock remain. **Need** = units to reach a safe target level.
- **Donor protection:** a spoke gives only units above its max, the Hub only units above its min. A donor is never pushed into shortage.
- **Matching:** most urgent receiver first, donors with the shortest transit first, donor stock never used twice.
- **Batch rule:** a transfer below the batch size is skipped unless the receiver is CRITICAL (then it is an Emergency Sub-Batch).
- **External alert:** any remaining need becomes a restock alert in units.
- **Validation:** stock is a whole number >= 0, demand >= 0, 0 <= critical < min < max, batch >= 1, names not empty. Bad CSV rows are rejected with a message.

# 7. Technology Stack
React, TypeScript, Vite and Tailwind CSS. Client-side only, no API keys. Hosted on Vercel.

# 8. How It Works
Choose a stress scenario (Normal, Demand Surge, Hub Shortage), review the suggested transfers and alerts, and click **Execute** or **Execute All**. Stock updates at once and the activity log records it. You can also edit values in the inventory table, filter it, Undo, Reset, and export the plan as CSV.

**Sample:** North has 8 units, a critical level of 10 and 1 day left, so it needs 28 units. The Hub can safely give only 5, so the app suggests a 5-unit emergency transfer and a 23-unit external restock alert.

# 9. Deployment Instructions
```
npm install
npm run dev
```
Build with `npm run build` (output in `dist`). Deploy by importing the GitHub repo into Vercel (Vite, output directory `dist`).

# 10. Assumptions and Limitations
Demand is a constant daily average and transit times are fixed. The demo has 1 hub, 4 spokes and 3 products. Data stays in the browser session. The app recommends transfers but does not connect to real warehouse systems.

# 11. Live Application Link
https://echelon-livid.vercel.app/
