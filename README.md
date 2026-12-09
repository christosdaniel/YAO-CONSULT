# Yao Consult & Business Ventures: Online Ordering, Delivery & Stock Management

Prototype for the Main Warehouse (Tantra Hills, Accra), built for the GHSCC.211 Software Design coursework.

The system has two **separate** parts. Both are web apps that run in any browser, so there is nothing to install on the company's PCs. Each has its own address and its own sign-in, and neither links to the other.

| Part | Who uses it | Live link | Folder |
|---|---|---|---|
| **Customer website** (responsive) | Customers on phone, tablet or desktop | https://christosdaniel.github.io/YAO-CONSULT/ | `prototype/website/` |
| **Company web app** | Warehouse staff, admin (manager) and drivers | https://christosdaniel.github.io/YAO-CONSULT/company/ | `prototype/company/` |

Both apps open on a **sign-in page**. Customers can create an account or reset a forgotten password (the prototype shows the SMS code on screen).

### What the website does not show

The customer website shows each drink's price per carton, but none of the company's internal information:

- no pricing rules (retail / wholesale tiers or the carton threshold; the right price is worked out silently in the cart)
- no stock levels: only *In stock* or *Out of stock*
- no product totals or category counts
- no fleet details (vehicles, registrations)
- no internal price notes or order classification

That information stays in the company web app.

In this prototype both apps keep their data in the same browser (localStorage) so that a demo order flows from one to the other. In the real system the website will call a public API that returns only customer-safe fields, and the company app will use a separate, staff-only API.

## How to run it

Use the live links above. Or open `prototype/website/index.html` (customers) or `prototype/company/index.html` (staff) in Chrome, Edge or Firefox; both work straight from the folder (`file://`). To demo the hand-over between them, use the same browser for both.

### Walkthrough

1. **Customer website:** sign in (or create an account, or use *Forgot password?*). Browse by category or search, open a product, choose the number of cartons and check out with pickup or delivery and a payment method. Follow the order under *My orders*, cancel it while it is still *Received*, pre-order an out-of-stock drink, and edit your details or password.
2. **Company web app:** sign in as admin or staff. Confirm the payment or clear the cheque under *Payments*, restock under *Stock* or *Pre-orders* (pending pre-orders are fulfilled), assign a vehicle and record the delivery under *Deliveries*, and take a phone order under *New order*. Click your name in the sidebar to change your details or password.
3. **Driver:** sign in as the driver. Only *Deliveries* is available.
4. Go back to the customer website: the order status and the updates have changed.

*Users & settings → Reset demo data* restores the starting data.

### Demo logins

| Role | Email | Password | Can use |
|---|---|---|---|
| Customer | kofi@example.com | demo1234 | Website: shop, checkout, my orders, pre-orders, my details |
| Admin (Manager) | admin@yao.demo | admin123 | Everything, including products & prices, users and business rules |
| Warehouse Staff | staff@yao.demo | staff123 | Dashboard, new orders, orders, pre-orders, stock, alerts, payments, deliveries |
| Driver | driver@yao.demo | driver123 | My deliveries only (record time and location) |

New customers can register on the website. The admin creates staff, driver and admin accounts under **Users & settings**.

## What the prototype covers

| Requirement | Where |
|---|---|
| FR1 Catalogue with category, pack and price per carton | Website: home, shop and product pages (from the 28/02/2026 price list). Wholesale and retail prices are kept in the company app |
| FR2 Register and log in | Website sign in / register; company web app staff sign in |
| FR3 Bulk orders (several products) | Cart and staff new-order screen; the order type (*Bulk*) shows in the company app only |
| FR4 Retail vs wholesale by quantity | Applied per product line automatically: retail for 1–3 cartons, wholesale from 4 (Admin → Users & settings, see OI1). Not explained on the website |
| FR5 Pickup or delivery | Checkout and new-order screen |
| FR6–FR7 Pre-orders, fulfilled on restock | Product page *Pre-order*; staff **Pre-orders** and **Restock** turn pending pre-orders into orders, oldest first |
| FR8 Delivery records vehicle, time and location | **Deliveries**: assign one of the 15 vehicles, then record the time and location (optional GPS) |
| FR9 Stock movements, time-stamped and linked to a user | **Stock activity** |
| FR10–FR11 Per-product threshold and low-stock alerts | **Products & prices** (threshold), **Low-stock alerts**, dashboard and bell icon |
| FR12 Phone and in-person orders | **New order** (Phone / Walk-in / WhatsApp) |
| FR13 Payment method and status; cheque Pending until cleared | Checkout; staff **Payments** → *Mark cleared* |
| FR14 Contact details | Website header, footer and Help page: phone and WhatsApp 0244 099 138, email paulmensah@yahoo.com |
| FR15 Admin manages products and prices | **Products & prices** (add / edit, flagged prices to check) |
| FR16 Role-based access | Sidebar and pages differ for Admin, Staff and Driver |
| NFR1 Hashed passwords | Salted SHA-256 in the prototype; use bcrypt or Argon2 in production |
| NFR2 Stock never below zero | Enforced in `store.js` (`moveStock`) |
| NFR3 Phone and desktop browsers | Both parts are responsive. Website tested at 360, 390, 768, 1024 and 1440 px wide, with a bottom menu, sticky *Add to cart* and *Checkout* bars on phones |
| Confidentiality | The website hides stock levels, pricing rules, product totals and fleet details (see above) |

## Project layout

```
index.html            forwards to the customer website (GitHub Pages entry)
company/index.html    forwards to the company web app
prototype/
  website/            CUSTOMER WEBSITE
    index.html
    shop.js           website pages
  company/            COMPANY WEB APP (staff / admin / driver)
    index.html
    staff.js          company app pages
  shared/
    css/styles.css    styles, brand colours navy #060080 and lime #94C11E
    js/data.js        product catalogue (generated)
    js/store.js       demo data store + business rules (pricing, stock, pre-orders, payments, deliveries, auth)
    js/icons.js       line icons
    assets/           client logo and product photos (alcohol.zip)
docs/                 product catalogue CSV, photo index CSV, use case & sequence diagrams (draw.io)
tools/build_data.py   regenerates prototype/shared/js/data.js from the catalogue CSV
```

`store.js` is laid out the same way as the service layer in the SRS (OrderService, StockService, PreOrderService, PaymentService, DeliveryService, AlertService). That makes it the blueprint for the planned Spring Boot REST API and MySQL database.

## Figma

UI design file: https://www.figma.com/design/C97s23MwUQKimctBwhdZkt

It contains the brand colour variables, the components (buttons, badges, product cards, headers and footers, the app sidebar) and the desktop Home, Shop and Product screens. The remaining screens are in this coded prototype. The file can be extended once the Figma plan allows more edits.

## Notes and open issues

- **Stock figures are demo values.** The client's sheet has a blank quantity column (OI6).
- Prices come from the client price list dated 28/02/2026. 37 lines have no carton price and show *Price on request*. Lines flagged for a price check are listed under **Products & prices → Prices to check**.
- Products without a supplied photo show a placeholder. Photos of non-alcoholic products are still to come from the client.
- Still to confirm with the client:
  - whether exactly 3 cartons is retail or wholesale (OI1)
  - the low-stock threshold (OI3)
  - how customers are told a pre-order is ready (OI12; the prototype shows an in-account update)
