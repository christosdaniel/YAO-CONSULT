# Yao Consult & Business Ventures: Online Ordering, Delivery & Stock Management

Prototype for the Main Warehouse (Tantra Hills, Accra), built for the GHSCC.211 Software Design coursework.

The system has two **separate** parts. Both are web apps that run in any browser, so there is nothing to install on the company's PCs. Each has its own address and its own sign-in, and neither links to the other.

| Part | Who uses it | Live link | Folder |
|---|---|---|---|
| **Customer website** (responsive) | Customers on phone, tablet or desktop | https://christosdaniel.github.io/YAO-CONSULT/ | `prototype/website/` |
| **Company web app** | Warehouse staff, admin (manager) and drivers | https://christosdaniel.github.io/YAO-CONSULT/company/ | `prototype/company/` |

Both apps open on a **sign-in page**. Customers can create an account or reset a forgotten password (the prototype shows the SMS code on screen).

### What the website does not show

The customer website shows each drink's price per carton and per bottle, but none of the company's internal information:

- no pricing rules (retail / wholesale tiers or the carton threshold; the right price is worked out silently in the cart)
- no stock levels: only *In stock* or *Out of stock*
- no product totals or category counts
- no fleet details: a customer only sees **their own driver** (name, picture, phone, number plate, type of truck) once that driver has accepted their order
- no internal price notes or order classification

That information stays in the company web app.

The website never downloads these figures. It reads the catalogue through `get_catalogue()`, which returns only the name, pack, the carton and bottle price, any offer, *in stock yes/no* and photos. The cart and checkout ask `quote()` for prices, so the quantity rule is applied on the server without being shown.

## How to open each system

The two systems are separate: different addresses, different sign-in pages, separate sessions. Signing out of one does not sign you out of the other, and an account only works in its own system.

| System | Who | Address | Sign in with |
|---|---|---|---|
| **Customer website** | Customers | https://christosdaniel.github.io/YAO-CONSULT/ | `kofi@example.com` / `demo1234`, or create an account |
| **Company web app** | Admin, warehouse staff, drivers | https://christosdaniel.github.io/YAO-CONSULT/company/ | `admin@yao.demo` / `admin123` (staff and driver accounts below) |

**Step 1: turn on GitHub Pages (once).** On GitHub open the repository → **Settings → Pages**. Under *Build and deployment*, pick *Deploy from a branch*. Then pick branch `claude/great-curie-hvv7pr` and folder `/ (root)`, and press **Save**. After a minute or two, both addresses above work.

**Step 2: open each one in its own tab** (or on its own device). Give customers only the website address; the company address is not linked from it. Bookmark the company address on the warehouse PCs and phones.

- A customer account cannot sign in to the company web app, and a staff account cannot sign in to the website. Both are shown "Email or password is incorrect", and the attempt is recorded.
- To test both as one person, open the website in one tab and the company app in another. Both can be signed in at the same time.
- **Without GitHub Pages:** download the repository (*Code → Download ZIP*), unzip it, and double-click `prototype/website/index.html` or `prototype/company/index.html`. Both still connect to Supabase.

## Accounts and sign-in records (Supabase)

Logins for both systems are handled by **Supabase** (project `yao-consult`, region London):

- **Supabase Auth** keeps the accounts and passwords (hashed with bcrypt on the server).
- **`public.profiles`** has one row per account. `kind` = `customer` (website) or `staff` (company web app), plus `role` (admin, staff, driver) and an `active` flag.
- **`public.login_events`** records every *sign-in*, *sign-out*, *failed sign-in* and *password change*, with the system (`website` or `company`), the email and the time.

Where to see the records:

- **Company web app → Sign-in records** (admin only) lists both systems, filtered by system and event.
- **Website → My account → Recent sign-ins** shows each customer their own.
- **Supabase dashboard → Table editor → `login_events`** shows everything.

Security is set in the database (row-level security):

- A customer sees only their own profile and records.
- Only an active admin can see every account and record, create staff accounts, reset staff passwords or disable an account.
- Nobody can make themself staff or change their own role.

The database setup is in `supabase/migrations/`, and the demo accounts are in `supabase/seed.sql`. The connection settings are in `prototype/shared/js/config.js`. The key there is the public *publishable* key, which is safe in a web page.

## Customers (company web app)

**Customers** (admin and warehouse staff) lists every customer, newest first:

- **Online accounts** from the website, read from Supabase through `list_customers()`, so a new sign-up appears straight away. Each shows the phone (tap to call, or WhatsApp), email, address, the date they joined, their last sign-in and number of sign-ins, and their orders and amount spent.
- **Phone, walk-in and WhatsApp buyers** without an account, taken from the orders and grouped by phone number.
- Filters for *New (30 days)*, *Online accounts*, *Phone / walk-in* and *Disabled*, plus search by name, business, phone or email. *View* opens the customer's details and order history.
- An admin can disable or enable a customer's account from that window. A disabled account can no longer sign in.

Drivers cannot open this page. Staff still cannot read the accounts or sign-in tables directly: the function checks the role in the database. **Sign-in records** stays admin-only, for security checks (failed attempts, who used which system).

## Stock, offers and product photos (Supabase)

The 527 products, their stock, offers and photos are stored in Supabase. A change made on one company PC is therefore seen on every other PC and on the website.

| Table / function | What it holds or does | Who can use it |
|---|---|---|
| `products` | Name, pack, wholesale and retail price, threshold, **stock**, photos | Staff read and edit; the website cannot read this table |
| `offers` | Offer price, label shown on the website, start and end date | Admin and staff create and end offers |
| `stock_movements` | Every stock change: product, +/− bottles (cartons while the pack size is unknown), reason, reference, user, time | Staff read; written only by the functions below |
| `settings` | Wholesale from N cartons, default low-stock threshold | Admin |
| `adjust_stock()` | Restock, count correction, phone and walk-in orders | Admin and staff. Stock can never go below zero |
| `place_order()` / `cancel_my_order()` | Prices the order on the server, takes the stock (all lines or none) and returns it on cancel | Signed-in customers; staff for phone, walk-in and WhatsApp orders |
| `get_catalogue()` / `quote()` | Customer-safe catalogue and prices (see above) | Anyone |
| Storage bucket `product-photos` | Uploaded photos (resized to 1200 px in the browser) | Public to view; admin and staff upload or remove |

**In the company web app:**

- **Stock:** *Restock* and *Count* update Supabase straight away and appear in *Stock activity* with your name. *Photos* opens the product's photos.
- **Offers** (new page): *New offer* → pick the product → enter the offer price or a % off → set the label (e.g. "Christmas deal") and the dates → *Save offer*. The website then shows the offer badge, the offer price and the normal price crossed out, and lists the product under *Offers*. Press *End offer* to go back to the normal price. If the wholesale price for a large order is lower, the customer gets the lower price.
- **Products & prices:** edit prices and thresholds, add products and manage photos. The photo window lets you upload one or more pictures (from a phone camera too), choose the main one and remove others.

**Photos supplied:** all 64 photos from `alcohol.zip` have been checked. 108 products have a photo, and 48 of them have several (the product page shows a gallery). The remaining photos are duplicates or show drinks that are not on the price list. Products without a photo show a picture for their category until one is uploaded.

**Database changes deploy automatically.** The Supabase project is connected to this repository (Supabase → Settings → Integrations → GitHub; production branch `claude/great-curie-hvv7pr`). New files in `supabase/migrations/` are applied when they are pushed. Each file name starts with the version already recorded in the database, so the existing files are not run twice.

Orders, pre-orders, payments, deliveries and drivers are now also kept in Supabase (next section), so a delivery assigned on the warehouse PC reaches the driver's phone.

## Cartons and bottles

Customers choose **Carton** or **Bottle** each time they add a drink: on the product page, and in a small window that opens from the *Add* button on a product card. The website shows the price per carton and per bottle and the total, but not how the price is worked out.

- **Bottles per carton** comes from the pack size (`12*1 LTR` → 12). 486 products have it. For the other 41, staff set it under *Stock → Count* or *Set*, when recording a restock, or under *Products & prices*. Until it is set, the product is sold by the carton only.
- **Price per bottle:** staff can type one under *Products & prices*. If it is left empty, the bottle price is the carton price ÷ bottles per carton (e.g. 188 ÷ 10 = 18.80).
- **Wholesale:** bottles count toward the wholesale quantity. With wholesale from 4 cartons, 40 bottles of a 10-bottle carton get the wholesale bottle price. An offer price also applies to bottles (offer ÷ bottles per carton).
- **Stock is kept in bottles** and shown as cartons + bottles (e.g. *321 ctn + 7 btl*). Restock and count forms take cartons plus loose bottles. Low-stock thresholds are still set in cartons.

## Orders and deliveries (Supabase)

| Table / function | What it holds or does |
|---|---|
| `orders`, `deliveries`, `preorders`, `notifications` | Orders with their lines (carton or bottle), each delivery attempt, pre-orders, and the updates shown to the customer |
| `vehicles`, `drivers` | The 15 trucks (number plate, type), and each driver's usual truck, picture and whether they are signed in |
| `assign_delivery()` / `unassign_delivery()` | Staff send a confirmed delivery order to a driver, with a truck |
| `respond_delivery()` / `start_delivery()` / `complete_delivery()` | The driver accepts or declines (with a reason), sets off and records the delivery |
| `list_drivers()` | Each driver's details and status, for admin and staff |
| `my_order_drivers()` | The customer's own driver, for their own orders only |

**The flow:**

1. The customer checks out with **Delivery**, types the address and a landmark, and drops a pin on the map or presses *Use my current location*. They can save the location to their account for next time.
2. **Staff** open the order and press **Confirm order**, then **Assign driver**. The window lists every driver with their status. It picks the driver's usual truck, and another truck can be chosen for this delivery.
3. The **driver** sees the delivery under *My deliveries* straight away and presses **Accept** or **Decline** (with a reason, which staff see so they can choose another driver).
4. Once accepted, the driver sees the customer's name, address, landmark and items (no prices), the cash to collect, and buttons to **Call**, **WhatsApp** and **Navigate**. *Navigate* opens Google Maps directions to the customer's pin.
5. **Start delivery** tells the customer the order is on its way. **Mark as delivered** records who received it, where it was delivered (the phone's GPS) and, for cash orders, that the cash was collected.
6. The customer's order page shows their driver's picture, name, phone, number plate and truck type, a map of the delivery spot and the progress: Received → Confirmed → Driver assigned → Out for delivery → Delivered.

**Driver status** (admin and staff, on *Dashboard*, *Deliveries* and *Drivers & trucks*): *Offline*, *Available* (signed in, no delivery), *Order given* (assigned or accepted) and *On delivery* (on the way). A driver shows as available when they sign in and offline when they sign out or press *Go offline*. The driver's app checks in every 2 minutes, and a driver not seen for 10 minutes is shown as offline. Pages update by themselves when a delivery changes.

**Records:** *Drivers & trucks* lists every delivery by day and by driver (assigned, left, delivered, received by, where). It also has each driver's details (usual truck, optional picture) and the trucks table (add, edit, take out of use). Drivers see their own deliveries day by day under **Delivery history**, with totals for today, the last 7 days and all time. New drivers are added under *Users & settings* with the Driver role.

**Maps:** the maps are OpenStreetMap through Leaflet 1.9.4 (free, no API key). Navigation opens Google Maps in a new tab or the Google Maps app (no key needed either). Address search uses OpenStreetMap's Nominatim. **Set the warehouse pin once** under *Users & settings → Warehouse location* (it is the starting point on the driver's map). No coordinates were filled in, so that the real location is used.

### One-time settings in the Supabase dashboard

1. **Authentication → URL Configuration** (needed, or the confirmation link opens `localhost:3000` and fails):
   - **Site URL:** `https://christosdaniel.github.io/YAO-CONSULT/prototype/website/`
   - **Redirect URLs** → *Add URL*: `https://christosdaniel.github.io/YAO-CONSULT/**`

   The confirmation and password-reset emails then bring people back to the right system. When the page is opened from a file, the emails still point to the live site (set in `config.js`). An email link works for one hour. If it has expired, sign in, and the website offers to send a new one.
2. **Authentication → Sign In / Providers → Email:** *Confirm email* is on by default, so new customers must click the link in their email before they can sign in. Supabase's built-in email sender only allows a few emails per hour. Add your own SMTP under **Authentication → Emails** before going live.
3. Optional: turn on **leaked password protection** under **Authentication → Passwords**.

To run the prototype without Supabase, remove the block in `prototype/shared/js/config.js`. The demo then uses its built-in offline logins.

### Walkthrough

1. **Customer website:** sign in (or create an account; or use *Forgot password?*, which emails a reset link). Browse by category or search, open a product, choose cartons or bottles and how many, and check out with pickup or delivery (pin on the map) and a payment method. Follow the order under *My orders*, cancel it while it is still *Received*, pre-order an out-of-stock drink, and edit your details or password.
2. **Company web app:** sign in as admin or staff. Confirm the order and assign a driver (order page or *Deliveries*), confirm the payment or clear the cheque under *Payments*, restock under *Stock* or *Pre-orders* (pending pre-orders are fulfilled), and take a phone order under *New order*. Click your name in the sidebar to change your details or password. Admins open **Sign-in records** to see who signed in to which system.
3. **Driver** (best on a phone): sign in as the driver, accept the delivery, press *Navigate*, *Start delivery* and *Mark as delivered*. *Delivery history* shows every day's deliveries.
4. Go back to the customer website: the order status and the updates have changed.

*Users & settings → Reset demo data* restores the starting data.

### Demo logins

| Role | Email | Password | Can use |
|---|---|---|---|
| Customer | kofi@example.com | demo1234 | Website: shop, checkout, my orders, pre-orders, my details |
| Admin (Manager) | admin@yao.demo | admin123 | Everything, including products & prices, users and business rules |
| Warehouse Staff | staff@yao.demo | staff123 | Dashboard, new orders, orders, pre-orders, stock, alerts, payments, deliveries, drivers & trucks, products & prices |
| Driver | driver@yao.demo | driver123 | My deliveries and delivery history |

In offline mode there is a second driver, `driver2@yao.demo` / `driver123` (Yaw Boateng). To have a second driver in Supabase, add one under *Users & settings*.

New customers can register on the website. The admin creates staff, driver and admin accounts under **Users & settings**.

## What the prototype covers

| Requirement | Where |
|---|---|
| FR1 Catalogue with category, pack and price per carton | Website: home, shop and product pages (from the 28/02/2026 price list). Wholesale and retail prices are kept in the company app |
| FR2 Register and log in | Website sign in / register; company web app staff sign in. Accounts and sign-in records in Supabase; all customers under **Customers** |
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
| FR15 Admin manages products and prices | **Products & prices** (add / edit, flagged prices to check, photos) and **Offers** (special prices shown on the website) |
| FR16 Role-based access | Sidebar and pages differ for Admin, Staff and Driver |
| NFR1 Hashed passwords | Supabase Auth (bcrypt). Offline demo mode: salted SHA-256 |
| NFR2 Stock never below zero | Enforced in the database (`stock >= 0`, `adjust_stock`, `reserve_stock`) and in `store.js` |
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
    js/config.js      Supabase project address and publishable key
    js/auth.js        sign-in through Supabase + sign-in records
    js/catalogue.js   products, stock, offers and photos through Supabase
    js/orders.js      orders, deliveries, drivers and trucks through Supabase (live updates)
    js/maps.js        maps: pin picker and delivery map (OpenStreetMap / Leaflet)
    js/vendor/        supabase-js 2.120 and Leaflet 1.9.4 (both open source)
    assets/           client logo and product photos (alcohol.zip)
supabase/             database migrations (accounts, sign-in records, products, stock, offers, photos, security rules) and demo accounts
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
- Products without a supplied photo show a category picture. Photos of non-alcoholic products are still to come from the client. Staff can upload them under *Products & prices → Photos*.
- Still to confirm with the client:
  - whether exactly 3 cartons is retail or wholesale (OI1)
  - the low-stock threshold (OI3)
  - how customers are told a pre-order is ready (OI12; the prototype shows an in-account update)
