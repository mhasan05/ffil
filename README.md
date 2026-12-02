# FFIL (Foster Feed Industries Ltd.) — Design Handoff Pack

Use this folder as the visual + content source of truth when building the frontend
(public website + admin console). Point Claude in VS Code at this README first.

## Folder map

| Path | What it is | Use it for |
|---|---|---|
| `screenshots/website/` | Full-page PNGs of the public site (14 pages) | Visual reference for layout and spacing |
| `screenshots/admin/` | Full-page PNGs of the admin console (20 screens) | Visual reference for the admin UI |
| `design/*.dc.html` | Design source for every page and shared component | **Exact** colors, sizes, copy, structure (inline styles) |
| `design/ffil-data.js` | Product/category/news sample data used by the designs | Seed data / mock API |
| `design/export/FFIL-All-Screens.html` | Standalone render of all website screens | Open in a browser to see the live design |
| `design/assets/`, `brand/` | FFIL logo, symbol, Logo & Pad PDF | Logos and brand assets |
| `brand/product-page-feedback.png` | Client feedback: remove "Order" button in header and "Add to Order" on product page; keep "Order Now" | Apply this change |

### Website pages → design file
Home → `Home.dc.html` · About → `About.dc.html` · Products → `Products.dc.html` ·
Product category → `Category.dc.html` · Product details → `Product.dc.html` ·
Quality Assurance → `Quality.dc.html` · Facilities → `Facilities.dc.html` ·
Farmer Support → `FarmerSupport.dc.html` · News → `News.dc.html` ·
News details → `Article.dc.html` · Contact → `Contact.dc.html` ·
Order / Checkout → `Order.dc.html` · Privacy → `Privacy.dc.html` ·
Terms → `Terms.dc.html` · 404 → `NotFound.dc.html`

Shared components: `SiteHeader.dc.html`, `SiteFooter.dc.html`, `PageHero.dc.html`,
`CtaBand.dc.html`, `FeedPack.dc.html` (the product bag illustration).

Admin console: all screens live in `Admin.dc.html` (login, dashboard, orders, order
details, customers, dealers, products, product editor, categories, pages, page
builder, news, article editor, media library, enquiries, users & roles, settings).

## Design tokens (taken from the source files)

```css
:root {
  --green:        #008B48; /* primary — buttons, active nav, CTA band */
  --green-bright: #00A155;
  --green-tint:   #E8F4EC;
  --navy:         #27277F; /* headings, top bar */
  --navy-dark:    #16164D; /* footer / admin sidebar */
  --navy-tint:    #D9DAF0;
  --red:          #C91D2B; /* poultry accent, bullets, badges */
  --ink:          #202B26; /* body text */
  --muted:        #65736B;
  --border:       #DCE6DE;
  --surface:      #F7F9F7;
  --white:        #FFFFFF;
}
```
Category colors: Poultry = red `#C91D2B`, Fish = navy `#27277F`, Cattle = green `#008B48`.

Fonts (Google Fonts): **Manrope** for headings and UI, **Inter** for body text.
Container max-width: 1200px, side padding 24px.

## Notes for the build
- `.dc.html` files use inline styles plus a few template tags (`<x-dc>`, `<sc-if>`,
  `{{ }}`) from the design tool. Read them for values and structure; don't copy the tags.
- **Some website screenshots show black section backgrounds.** That's an export glitch:
  those sections are white/light in the real design. Trust the `.dc.html` files.
- The Home page PNG was too big to export, so use `Home.dc.html` or
  `export/FFIL-All-Screens.html` for the homepage.
- Currency is BDT (৳), with Bangladeshi number grouping (e.g. ৳1,55,380).

## Suggested first prompt for Claude in VS Code
> Read `ffil-design/README.md`. Set up the design tokens and fonts, then build
> `SiteHeader` and `SiteFooter` from their `.dc.html` files. After that, build the
> Home page from `design/Home.dc.html`, checking it against the screenshots. Match
> colors, spacing and copy exactly.
