"""Builds yao-use-case-and-sequence.drawio (one file, several pages).

Run:  python3 diagrams/make_diagrams.py
Open the .drawio file in draw.io (app.diagrams.net or the desktop app).
"""
from xml.sax.saxutils import escape
import os


def val(label):
    """Plain text -> draw.io HTML label, escaped for an XML attribute."""
    return escape(escape(label).replace("\n", "<br>"), {'"': "&quot;"})

OUT = os.path.join(os.path.dirname(__file__), "yao-use-case-and-sequence.drawio")
NAVY, LIME = "#060080", "#94c11e"


class Page:
    def __init__(self, name, w, h):
        self.name, self.w, self.h, self.cells, self.n = name, w, h, [], 1

    def nid(self):
        self.n += 1
        return f"c{self.n}"

    def v(self, label, x, y, w, h, style, parent="1"):
        i = self.nid()
        self.cells.append(f'<mxCell id="{i}" value="{val(label)}" style="{style}" vertex="1" parent="{parent}"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
        return i

    def e(self, src, dst, style, label="", pts=()):
        i = self.nid()
        p = "".join(f'<mxPoint x="{x}" y="{y}"/>' for x, y in pts)
        arr = f'<Array as="points">{p}</Array>' if pts else ""
        self.cells.append(f'<mxCell id="{i}" value="{val(label)}" style="{style}" edge="1" parent="1" source="{src}" target="{dst}"><mxGeometry relative="1" as="geometry">{arr}</mxGeometry></mxCell>')
        return i

    def line(self, x1, y1, x2, y2, style, label="", pts=()):
        i = self.nid()
        p = "".join(f'<mxPoint x="{x}" y="{y}"/>' for x, y in pts)
        arr = f'<Array as="points">{p}</Array>' if pts else ""
        self.cells.append(f'<mxCell id="{i}" value="{val(label)}" style="{style}" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="{x1}" y="{y1}" as="sourcePoint"/><mxPoint x="{x2}" y="{y2}" as="targetPoint"/>{arr}</mxGeometry></mxCell>')

    def xml(self, idx):
        body = '<mxCell id="0"/><mxCell id="1" parent="0"/>' + "".join(self.cells)
        return f'<diagram id="p{idx}" name="{escape(self.name)}"><mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="{self.w}" pageHeight="{self.h}" math="0" shadow="0"><root>{body}</root></mxGraphModel></diagram>'


ACTOR = "shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;outlineConnect=0;fontStyle=1;fillColor=#ffffff;strokeColor=" + NAVY + ";"
UC = "ellipse;whiteSpace=wrap;html=1;fillColor=#eeeefb;strokeColor=" + NAVY + ";fontSize=12;"
UC_ADMIN = "ellipse;whiteSpace=wrap;html=1;fillColor=#fef4e6;strokeColor=#b54708;fontSize=12;"
UC_DRV = "ellipse;whiteSpace=wrap;html=1;fillColor=#f2f8e3;strokeColor=#5c7a12;fontSize=12;"
BOX = "rounded=0;whiteSpace=wrap;html=1;verticalAlign=top;align=center;fontStyle=1;fontSize=15;fillColor=none;strokeColor=#5b5b76;spacingTop=6;"
ASSOC = "endArrow=none;html=1;strokeColor=#5b5b76;"
TO_LEFT = ASSOC + "exitX=1;exitY=0.5;exitDx=0;exitDy=0;entryX=0;entryY=0.5;entryDx=0;entryDy=0;"   # actor on the left
TO_RIGHT = ASSOC + "exitX=0;exitY=0.5;exitDx=0;exitDy=0;entryX=1;entryY=0.5;entryDx=0;entryDy=0;"  # actor on the right
INC = "endArrow=open;dashed=1;html=1;strokeColor=#5b5b76;fontSize=11;"
GEN = "endArrow=block;endFill=0;html=1;strokeColor=#14142b;"
TITLE = "text;html=1;fontSize=20;fontStyle=1;align=left;verticalAlign=top;"
NOTE = "shape=note;whiteSpace=wrap;html=1;size=14;fillColor=#fffbe6;strokeColor=#c9b458;align=left;spacingLeft=6;fontSize=11;verticalAlign=top;"


def usecase_customer():
    p = Page("Use case · Customer website", 1450, 1250)
    p.v("Use case diagram — Customer website (Yao Consult & Business Ventures)", 40, 20, 1100, 30, TITLE)
    p.v("Customer website", 260, 70, 980, 1120, BOX)
    cust = p.v("Customer", 90, 540, 40, 80, ACTOR)
    gm = p.v("Map service\n(location pin)", 1300, 800, 40, 80, ACTOR + "fontStyle=0;")
    uc = {}
    col1 = ["reg", "in", "reset", "acct", "signins", "browse", "view", "add", "cart", "checkout", "track", "help"]
    lab = {"reg": "Create an account", "in": "Sign in", "reset": "Reset forgotten password", "acct": "Manage my details and password",
           "signins": "See my recent sign-ins", "browse": "Browse and search drinks\n(by category, offers, in stock)",
           "view": "View product\n(photos, carton & bottle price)", "add": "Add to cart", "cart": "Manage cart\n(change quantity, remove)",
           "checkout": "Check out and place order", "track": "Track my order\n(status steps, driver details)", "help": "Contact us\n(call, WhatsApp, email)"}
    Y = {k: 110 + i * 84 for i, k in enumerate(col1)}
    for k in col1:
        uc[k] = p.v(lab[k], 300, Y[k], 240, 60, UC)
        p.e(cust, uc[k], TO_LEFT)
    side = [("price", "Ask for price on WhatsApp\n(drinks without a price)", 620, Y["view"] - 20), ("per", "Choose carton or bottle", 620, Y["add"] - 16),
            ("pre", "Pre-order an out-of-stock drink", 620, Y["add"] + 50), ("ful", "Choose pickup or delivery", 620, Y["checkout"] - 34),
            ("pay", "Choose payment method\n(Cash, MoMo, bank transfer, cheque)", 620, Y["checkout"] + 40), ("pin", "Set delivery location on the map\n(address, landmark, GPS)", 930, Y["checkout"] - 34),
            ("drv", "Call or WhatsApp my driver", 620, Y["track"] + 40), ("cancel", "Cancel my order\n(before it is confirmed)", 620, Y["help"] + 40)]
    for k, l, x, y in side:
        uc[k] = p.v(l, x, y, 250, 60, UC)
    for a, b in [("add", "per"), ("checkout", "ful"), ("checkout", "pay")]:
        p.e(uc[a], uc[b], INC, "«include»")
    for a, b in [("pre", "add"), ("pin", "ful"), ("drv", "track"), ("cancel", "track"), ("price", "view")]:
        p.e(uc[a], uc[b], INC, "«extend»")
    p.e(uc["pin"], gm, ASSOC + "exitX=1;exitY=0.5;exitDx=0;exitDy=0;entryX=0;entryY=0.5;entryDx=0;entryDy=0;")
    p.v("Notes\n• Sign-in is needed before the shop opens; every sign-in, sign-out and failed attempt is recorded.\n• «extend» = only in some cases (e.g. pre-order only when the drink is out of stock).\n• Prices, stock and wholesale rules are checked on the server when the order is placed.", 930, 110, 270, 150, NOTE)
    return p


def usecase_company():
    p = Page("Use case · Company web app", 1600, 1640)
    p.v("Use case diagram — Company web app (admin, warehouse staff, drivers)", 40, 20, 1200, 30, TITLE)
    p.v("Company web app", 250, 70, 1110, 1520, BOX)
    uc = {}
    colA = [("dash", "View dashboard\n(orders, low stock, cheques, deliveries)"), ("neworder", "Record phone / walk-in / WhatsApp order"),
            ("orders", "Manage orders\n(confirm, preparing, ready, collected, cancel)"), ("pay", "Confirm payment / cheque cleared"),
            ("assign", "Assign driver and truck"), ("board", "Follow deliveries board"), ("stock", "Restock and adjust stock\n(cartons + loose bottles)"),
            ("alerts", "View low-stock alerts"), ("activity", "View stock activity log"), ("offers", "Manage offers"), ("preorders", "Handle pre-orders"),
            ("customers", "View customers"), ("drivers", "Manage drivers and trucks"), ("prices", "Edit products, prices and photos")]
    adm = [("users", "Create staff, driver and admin accounts"), ("resetpw", "Reset a staff password"),
           ("settings", "Change settings\n(warehouse pin, wholesale minimum, alert level)"), ("records", "View sign-in records\n(both systems)")]
    Y = {}
    for i, (k, l) in enumerate(colA):
        Y[k] = 200 + i * 74
        uc[k] = p.v(l, 290, Y[k], 260, 58, UC)
    for i, (k, l) in enumerate(adm):
        Y[k] = 1290 + i * 74
        uc[k] = p.v(l, 290, Y[k], 260, 58, UC_ADMIN)
    staff = p.v("Warehouse staff", 100, 640, 40, 80, ACTOR)
    admin = p.v("Admin", 100, 1370, 40, 80, ACTOR)
    uc["in"] = p.v("Sign in (company)", 640, 100, 240, 58, UC)
    uc["unassign"] = p.v("Unassign / re-assign a delivery", 620, Y["assign"], 240, 58, UC)
    uc["pcarton"] = p.v("Set bottles per carton", 620, Y["stock"], 240, 58, UC)
    D = [("online", "Go online / offline"), ("jobs", "View my deliveries"), ("accept", "Accept a job"), ("start", "Start delivery\n(share live location)"),
         ("done", "Complete delivery\n(received by, cash collected, GPS)"), ("hist", "View delivery history by day"), ("nav", "Navigate to customer")]
    for i, (k, l) in enumerate(D):
        Y[k] = 200 + i * 100
        uc[k] = p.v(l, 1060, Y[k], 230, 62, UC_DRV)
    uc["decline"] = p.v("Decline a job with a reason", 800, Y["jobs"] + 40, 220, 58, UC_DRV)
    uc["call"] = p.v("Call / WhatsApp customer", 800, Y["nav"] + 50, 220, 58, UC_DRV)
    drv = p.v("Driver", 1450, 480, 40, 80, ACTOR)
    maps = p.v("Google Maps", 1450, Y["nav"] - 10, 40, 80, ACTOR + "fontStyle=0;")
    p.e(admin, staff, GEN)  # admin can do everything staff can
    # sign-in lines run above both columns so they cross nothing
    p.e(staff, uc["in"], ASSOC + "exitX=0.5;exitY=0;exitDx=0;exitDy=0;entryX=0;entryY=0.5;entryDx=0;entryDy=0;", pts=[(120, 129)])
    p.e(drv, uc["in"], ASSOC + "exitX=0.5;exitY=0;exitDx=0;exitDy=0;entryX=1;entryY=0.5;entryDx=0;entryDy=0;", pts=[(1470, 129)])
    for k, _ in colA:
        p.e(staff, uc[k], TO_LEFT)
    for k, _ in adm:
        p.e(admin, uc[k], TO_LEFT)
    for k, _ in D:
        p.e(drv, uc[k], TO_RIGHT)
    p.e(uc["pcarton"], uc["stock"], INC, "«extend»")
    p.e(uc["unassign"], uc["assign"], INC, "«extend»")
    p.e(uc["decline"], uc["jobs"], INC, "«extend»")
    p.e(uc["call"], uc["nav"], INC, "«extend»")
    p.e(uc["nav"], maps, ASSOC + "exitX=1;exitY=0.5;exitDx=0;exitDy=0;entryX=0;entryY=0.5;entryDx=0;entryDy=0;")
    p.v("Legend\n■ blue = warehouse staff (admin can do these too)\n■ orange = admin only\n■ green = driver\nAdmin ─▷ Warehouse staff: admin inherits every staff use case.", 640, 1290, 270, 110, NOTE)
    return p


# ---------------- sequence diagrams ----------------
LL = "shape=umlLifeline;perimeter=lifelinePerimeter;whiteSpace=wrap;html=1;container=0;collapsible=0;recursiveResize=0;outlineConnect=0;fillColor=#eeeefb;strokeColor=" + NAVY + ";fontStyle=1;"
LLA = "shape=umlLifeline;participant=umlActor;perimeter=lifelinePerimeter;whiteSpace=wrap;html=1;container=0;collapsible=0;recursiveResize=0;verticalAlign=top;spacingTop=36;outlineConnect=0;fillColor=#ffffff;strokeColor=" + NAVY + ";fontStyle=1;"
MSG = "html=1;verticalAlign=bottom;endArrow=block;endFill=1;strokeColor=#14142b;fontSize=11;"
RET = "html=1;verticalAlign=bottom;endArrow=open;dashed=1;strokeColor=#5b5b76;fontSize=11;"
ASY = "html=1;verticalAlign=bottom;endArrow=open;strokeColor=#14142b;fontSize=11;"
FRAME = "shape=umlFrame;whiteSpace=wrap;html=1;pointerEvents=0;width=60;height=24;fillColor=none;strokeColor=#5b5b76;fontStyle=1;"
GUARD = "text;html=1;fontSize=11;fontStyle=2;align=left;verticalAlign=top;"
SEP = "endArrow=none;dashed=1;html=1;strokeColor=#5b5b76;"


def sequence(name, title, parts, steps, gap=200):
    xs = {}
    x = 60
    for k, lab, is_actor in parts:
        xs[k] = x + 70
        x += gap
    width = x + 40
    y = [160]
    ops = []

    def walk(steps, depth):
        for s in steps:
            t = s[0]
            if t in ("m", "r", "a"):
                ops.append((t, y[0], s[1], s[2], s[3]))
                y[0] += 42
            elif t == "self":
                ops.append(("self", y[0], s[1], s[2]))
                y[0] += 56
            elif t == "note":
                ops.append(("note", y[0], s[1], s[2], s[3] if len(s) > 3 else 1))
                y[0] += 54
            elif t in ("alt", "opt", "loop"):
                top = y[0] - 10
                y[0] += 14
                seps = []
                for bi, (guard, sub) in enumerate(s[1]):
                    if bi:
                        seps.append(y[0] - 10)
                        y[0] += 4
                    ops.append(("guard", y[0] - 6, guard, depth))
                    y[0] += 34
                    walk(sub, depth + 1)
                ops.append(("frame", top, y[0] + 4, t, seps, depth))
                y[0] += 34

    walk(steps, 0)
    H = y[0] + 60
    p = Page(name, width, H + 40)
    p.v(title, 40, 20, width - 80, 30, TITLE)
    for k, lab, is_actor in parts:
        p.v(lab, xs[k] - 70, 70, 140, H - 70, LLA if is_actor else LL)
    lo, hi = min(xs.values()) - 90, max(xs.values()) + 90
    for op in ops:
        t = op[0]
        if t in ("m", "r", "a"):
            _, yy, a, b, lab = op
            p.line(xs[a], yy, xs[b], yy, {"m": MSG, "r": RET, "a": ASY}[t], lab)
        elif t == "self":
            _, yy, a, lab = op
            p.line(xs[a], yy, xs[a], yy + 30, MSG + "align=left;spacingLeft=4;", lab, pts=[(xs[a] + 40, yy), (xs[a] + 40, yy + 30)])
        elif t == "note":
            _, yy, a, lab, span = op
            p.v(lab, xs[a] - 60, yy - 16, 120 + (span - 1) * gap, 44, NOTE)
        elif t == "guard":
            _, yy, lab, depth = op
            p.v(lab, lo + 66 + depth * 12, yy, 520, 20, GUARD)
        elif t == "frame":
            _, top, bot, kind, seps, depth = op
            p.v(kind, lo + depth * 12, top - 4, hi - lo - depth * 24, bot - top + 8, FRAME)
            for sy in seps:
                p.line(lo + depth * 12, sy, hi - depth * 12, sy, SEP)
    return p


def sd_signin():
    parts = [("u", "Customer / staff /\ndriver", True), ("app", "Website or\ncompany app", False), ("auth", "Supabase Auth", False), ("db", "Supabase database", False)]
    steps = [
        ("m", "u", "app", "enter email + password, press Sign in"),
        ("m", "app", "auth", "signInWithPassword(email, password)"),
        ("alt", [
            ("[email or password wrong, or email not confirmed]", [
                ("r", "auth", "app", "error"),
                ("m", "app", "db", "log_failed_login(email, app)"),
                ("r", "app", "u", "\"Email or password is incorrect\" / \"Please confirm your email first\""),
            ]),
            ("[password correct]", [
                ("r", "auth", "app", "session + user id"),
                ("m", "app", "db", "read profiles (kind, role, active)"),
                ("r", "db", "app", "profile"),
                ("alt", [
                    ("[account is for the other system, or disabled]", [
                        ("m", "app", "auth", "sign out"),
                        ("m", "app", "db", "log_failed_login(email, app)"),
                        ("r", "app", "u", "error message"),
                    ]),
                    ("[account matches this system]", [
                        ("m", "app", "db", "insert login_events (sign_in, app, device)"),
                        ("r", "app", "u", "open home page (customer) / dashboard (staff) / My deliveries (driver)"),
                    ]),
                ]),
            ]),
        ]),
        ("note", "db", "Admin sees every record in Sign-in records; a customer sees only their own sign-ins.", 2),
    ]
    return sequence("Sequence · Sign in", "Sequence diagram 1 — Sign in (both systems, with sign-in record)", parts, steps, gap=230)


def sd_order():
    parts = [("c", "Customer", True), ("web", "Customer\nwebsite", False), ("db", "Supabase database\n(server functions)", False), ("co", "Company app\n(staff)", False)]
    steps = [
        ("m", "c", "web", "open Shop, search or pick a category"),
        ("m", "web", "db", "get_catalogue()"),
        ("r", "db", "web", "drinks, carton & bottle prices, offers, in stock yes/no"),
        ("m", "c", "web", "press Add on a drink"),
        ("self", "web", "show sheet: Carton or Bottle, quantity"),
        ("m", "web", "db", "quote([{id, qty, per}])"),
        ("r", "db", "web", "price + total, enough stock?"),
        ("alt", [
            ("[enough stock]", [("m", "c", "web", "Add to cart"), ("r", "web", "c", "\"1 carton of … added to cart\"")]),
            ("[out of stock]", [("m", "c", "web", "Pre-order"), ("m", "web", "db", "create_preorder(product, qty, per)"), ("r", "db", "web", "pre-order PO-…"), ("r", "web", "c", "shown under My pre-orders")]),
        ]),
        ("m", "c", "web", "Checkout: pickup or delivery, payment method"),
        ("opt", [("[delivery]", [("m", "c", "web", "type address / landmark, drop pin or use GPS")])]),
        ("m", "c", "web", "Place order"),
        ("m", "web", "db", "place_order(items, fulfilment, payment, address, pin)"),
        ("self", "db", "check stock, prices, bottle rules,\nwholesale minimum; take stock; new order YC-…"),
        ("alt", [
            ("[a check fails]", [("r", "db", "web", "error (e.g. not enough stock — reduce or pre-order)"), ("r", "web", "c", "message on checkout page")]),
            ("[all checks pass]", [("r", "db", "web", "order YC-… (status Received / Awaiting payment)"), ("r", "web", "c", "\"Order placed — thank you\" + status steps"),
                                   ("a", "db", "co", "live update (orders changed)")]),
        ]),
    ]
    return sequence("Sequence · Place order", "Sequence diagram 2 — Customer orders drinks by carton or bottle", parts, steps, gap=260)


def sd_delivery():
    parts = [("s", "Warehouse staff", True), ("co", "Company app", False), ("db", "Supabase database\n(server functions)", False), ("d", "Driver\n(company app on phone)", True), ("c", "Customer\n(website)", True)]
    steps = [
        ("m", "s", "co", "open order YC-…, Confirm"),
        ("m", "co", "db", "set_order_status(order, Confirmed)"),
        ("opt", [("[MoMo / bank transfer / cheque]", [("m", "co", "db", "confirm_payment(order)")])]),
        ("m", "s", "co", "Assign driver: choose driver + truck"),
        ("m", "co", "db", "list_drivers()"),
        ("r", "db", "co", "drivers with status (available / on delivery / offline)"),
        ("m", "co", "db", "assign_delivery(order, driver, truck)"),
        ("self", "db", "delivery = Assigned;\norder = Driver assigned"),
        ("a", "db", "d", "live update: new job"),
        ("alt", [
            ("[driver declines]", [
                ("m", "d", "db", "respond_delivery(job, false, reason)"),
                ("self", "db", "delivery = Declined (reason kept);\norder back to Confirmed"),
                ("a", "db", "co", "job shows in \"Needs a driver\" with the reason"),
                ("note", "s", "Staff assign another driver (same steps again).", 1),
            ]),
            ("[driver accepts]", [
                ("m", "d", "db", "respond_delivery(job, true)"),
                ("a", "db", "c", "order page shows driver name, phone, truck"),
                ("self", "d", "Navigate (Google Maps),\ncall or WhatsApp the customer"),
                ("m", "d", "db", "start_delivery(job)"),
                ("self", "db", "delivery = On the way;\norder = Out for delivery; notify customer"),
                ("a", "db", "c", "\"Order YC-… is on its way\""),
                ("loop", [("[while on the way]", [("a", "d", "db", "share live location"), ("a", "db", "c", "driver position on the map")])]),
                ("m", "d", "db", "complete_delivery(job, GPS, received by, cash collected, note)"),
                ("self", "db", "delivery + order = Delivered;\ncash paid → payment Paid; notify customer"),
                ("a", "db", "c", "\"Order YC-… was delivered\""),
                ("a", "db", "co", "deliveries board: Done today"),
            ]),
        ]),
    ]
    return sequence("Sequence · Assign & deliver", "Sequence diagram 3 — Staff assign a driver; driver accepts or declines and delivers", parts, steps, gap=250)


def sd_stock():
    parts = [("s", "Warehouse staff", True), ("co", "Company app", False), ("db", "Supabase database", False), ("web", "Customer website", False)]
    steps = [
        ("m", "s", "co", "open Low-stock alerts or Stock"),
        ("m", "co", "db", "read products (stock in bottles, per carton, alert level)"),
        ("r", "db", "co", "list shown as \"3 ctn + 5 btl\""),
        ("opt", [("[bottles per carton not set]", [("m", "s", "co", "Set per carton"), ("m", "co", "db", "set_per_carton(product, n)")])]),
        ("m", "s", "co", "Restock: cartons received + loose bottles, note"),
        ("self", "co", "units = cartons × bottles per carton + loose bottles"),
        ("m", "co", "db", "restock(product, units, note)"),
        ("self", "db", "stock += units; write stock activity\n(Restock in, who, when, note)"),
        ("loop", [("[for each pending pre-order of this drink, oldest first]", [
            ("self", "db", "create order from the pre-order;\npre-order = Fulfilled"),
            ("a", "db", "web", "notify customer: back in stock, pre-order PO-… is now order YC-…"),
        ])]),
        ("r", "db", "co", "new stock level + converted pre-orders; alert cleared if above level"),
        ("a", "db", "web", "drink shows In stock again"),
    ]
    return sequence("Sequence · Restock", "Sequence diagram 4 — Restock, low-stock alert and waiting pre-orders", parts, steps, gap=260)


pages = [usecase_customer(), usecase_company(), sd_signin(), sd_order(), sd_delivery(), sd_stock()]
xml = '<mxfile host="app.diagrams.net" type="device">' + "".join(pg.xml(i) for i, pg in enumerate(pages)) + "</mxfile>"
with open(OUT, "w", encoding="utf-8") as f:
    f.write(xml)
print("wrote", OUT, len(xml))
