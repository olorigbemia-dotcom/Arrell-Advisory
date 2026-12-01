# Navigation and homepage review

Homepage follows Training & Workshops (business labs, individual learning, organizational training), Advisory & Consulting (services and assessment), Explore Arrell Advisory (insights, work, about, proof), followed by strategy CTA. Existing workshop registration destinations remain intact. Shared navigation script and stylesheet provide desktop disclosures, mobile navigation, and contextual workshop links. Root pages using scripts.js load the module; independent workshop pages load it directly. Redirect stubs remain untouched. Physical browser QA and deployment are pending.
# Mobile navigation review

Shared scripts and styles replace the low-contrast overlay on pages using #mobileMenu and .mobile-toggle. Dedicated workshop and AI Ready Leaders pages with independent navigation are not changed by this patch. Desktop links are unchanged. Test on physical iOS Safari and Android Chrome at small and landscape sizes, including opening from a scrolled page, scrolling the menu, close/Escape, focus, cookie consent, back navigation and each destination. The main branch is not modified by this review branch.
