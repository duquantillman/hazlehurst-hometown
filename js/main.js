/*
  Hazlehurst Community Guide: page behavior
  Renders events and directory listings from js/data.js.
  Everything is built with textContent (never innerHTML),
  so text in data.js can't inject markup into the page.
*/

(function () {
  "use strict";

  const CATEGORY_LABELS = {
    business: "Business",
    church: "Church",
    school: "School",
    community: "Community",
  };

  // ---------- small helpers ----------

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function safeUrl(url) {
    // Only allow regular web links in data.js.
    return typeof url === "string" && /^https?:\/\//i.test(url) ? url : null;
  }

  function parseDate(iso) {
    // "2026-08-22" -> local date at midnight (avoids time zone shifts)
    if (!iso) return null;
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function formatDate(date) {
    return date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  function startOfToday() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  // ---------- site links ----------

  function setUpLinks() {
    const email = SITE.contactEmail;
    const subject = encodeURIComponent("Hazlehurst Community Guide listing");
    const mailto = "mailto:" + email + "?subject=" + subject;

    document.getElementById("contact-link").href = mailto;
    document.getElementById("footer-contact").href =
      "mailto:" + email + "?subject=" + encodeURIComponent("Hazlehurst Community Guide correction");

    const repo = safeUrl(SITE.githubRepo);
    const repoLink = document.getElementById("repo-link");
    if (repo) repoLink.href = repo;
    else repoLink.hidden = true;

    document.getElementById("footer-builder").textContent = SITE.builtBy;
    document.getElementById("year").textContent = String(new Date().getFullYear());
  }

  // ---------- events ----------

  function renderEvents() {
    const today = startOfToday();
    const upcoming = [];
    const past = [];

    EVENTS.forEach(function (event) {
      const date = parseDate(event.date);
      const item = Object.assign({}, event, { _date: date });
      if (date && date < today) past.push(item);
      else upcoming.push(item);
    });

    // Dated events first, soonest at the top. Undated events after them.
    upcoming.sort(function (a, b) {
      if (a._date && b._date) return a._date - b._date;
      if (a._date) return -1;
      if (b._date) return 1;
      return (a.sample ? 1 : 0) - (b.sample ? 1 : 0);
    });
    past.sort(function (a, b) { return b._date - a._date; });

    const board = document.getElementById("events-upcoming");
    board.replaceChildren();

    upcoming.forEach(function (event) {
      const row = el("div", "timetable__row");
      row.setAttribute("role", "row");

      const dateText = event.dateLabel || (event._date ? formatDate(event._date) : "Date to be announced");
      const dateCell = el("div", "timetable__date", dateText);
      dateCell.setAttribute("role", "cell");
      if (event.time) {
        dateCell.appendChild(el("span", "timetable__time", " " + event.time));
      }

      const eventCell = el("div", "timetable__event");
      eventCell.setAttribute("role", "cell");
      eventCell.appendChild(el("p", "timetable__title", event.title));
      if (event.description) eventCell.appendChild(el("p", "timetable__desc", event.description));
      const link = safeUrl(event.link);
      if (link) {
        const a = el("a", null, "Event details");
        a.href = link;
        a.rel = "noopener";
        eventCell.appendChild(a);
      }

      const whereCell = el("div", "timetable__where");
      whereCell.setAttribute("role", "cell");
      whereCell.appendChild(el("p", null, event.where || ""));
      if (event.sample) whereCell.appendChild(el("span", "listing__badge", "Sample"));

      row.append(dateCell, eventCell, whereCell);
      board.appendChild(row);
    });

    document.getElementById("events-empty").hidden = upcoming.length > 0;

    const pastWrap = document.getElementById("events-past-wrap");
    const pastList = document.getElementById("events-past");
    pastList.replaceChildren();
    past.slice(0, 5).forEach(function (event) {
      const li = el("li");
      li.appendChild(el("strong", null, event.title));
      li.appendChild(document.createTextNode(", " + formatDate(event._date) + ", " + event.where + ". "));
      const link = safeUrl(event.link);
      if (link) {
        const a = el("a", null, "Read about it");
        a.href = link;
        a.rel = "noopener";
        li.appendChild(a);
      }
      pastList.appendChild(li);
    });
    pastWrap.hidden = past.length === 0;
  }

  // ---------- directory ----------

  const state = { category: "all", query: "" };

  function renderFilters() {
    const group = document.getElementById("directory-filters");
    const present = Object.keys(CATEGORY_LABELS).filter(function (key) {
      return LISTINGS.some(function (l) { return l.category === key; });
    });
    const options = [{ key: "all", label: "All" }].concat(
      present.map(function (key) { return { key: key, label: CATEGORY_LABELS[key] }; })
    );

    options.forEach(function (option) {
      const button = el("button", "chip", option.label);
      button.type = "button";
      button.dataset.category = option.key;
      button.setAttribute("aria-pressed", String(option.key === state.category));
      button.addEventListener("click", function () {
        state.category = option.key;
        group.querySelectorAll(".chip").forEach(function (chip) {
          chip.setAttribute("aria-pressed", String(chip.dataset.category === state.category));
        });
        renderListings();
      });
      group.appendChild(button);
    });
  }

  function matches(listing) {
    if (state.category !== "all" && listing.category !== state.category) return false;
    if (!state.query) return true;
    const haystack = [listing.name, listing.description, listing.address, CATEGORY_LABELS[listing.category]]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return state.query
      .toLowerCase()
      .split(/\s+/)
      .every(function (word) { return haystack.includes(word); });
  }

  function renderListings() {
    const list = document.getElementById("directory-list");
    const empty = document.getElementById("directory-empty");
    const count = document.getElementById("directory-count");

    // Real listings first (alphabetical), sample placeholders last.
    const results = LISTINGS.filter(matches).sort(function (a, b) {
      if (!!a.sample !== !!b.sample) return a.sample ? 1 : -1;
      return a.name.localeCompare(b.name);
    });

    list.replaceChildren();

    results.forEach(function (listing) {
      const classes = ["listing", "listing--" + listing.category];
      if (listing.sample) classes.push("listing--sample");
      const card = el("article", classes.join(" "));

      const top = el("div", "listing__top");
      top.appendChild(el("span", "listing__type", CATEGORY_LABELS[listing.category] || "Listing"));
      if (listing.sample) top.appendChild(el("span", "listing__badge", "Sample"));
      card.appendChild(top);

      card.appendChild(el("h3", "listing__name", listing.name));
      if (listing.description) card.appendChild(el("p", "listing__desc", listing.description));

      const meta = el("ul", "listing__meta");
      if (listing.address) {
        const addressItem = el("li");
        if (listing.sample) {
          addressItem.textContent = listing.address;
        } else {
          const addressLink = el("a", null, listing.address);
          addressLink.href = "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent(listing.address);
          addressLink.target = "_blank";
          addressLink.rel = "noopener noreferrer";
          addressLink.setAttribute("aria-label", "Open " + listing.address + " in Google Maps");
          addressItem.appendChild(addressLink);
        }
        meta.appendChild(addressItem);
      }
      if (listing.phone) {
        const li = el("li");
        const digits = listing.phone.replace(/[^\d+]/g, "");
        if (digits.length >= 10 && !listing.sample) {
          const a = el("a", null, listing.phone);
          a.href = "tel:" + digits;
          li.appendChild(a);
        } else {
          li.textContent = listing.phone;
        }
        meta.appendChild(li);
      }
      const site = safeUrl(listing.website);
      if (site) {
        const li = el("li");
        const a = el("a", null, "Visit website");
        a.href = site;
        a.rel = "noopener";
        li.appendChild(a);
        meta.appendChild(li);
      }
      if (meta.children.length) card.appendChild(meta);

      list.appendChild(card);
    });

    const realCount = results.filter(function (l) { return !l.sample; }).length;
    count.textContent = "Showing " + realCount + (realCount === 1 ? " listing" : " listings") +
      (results.length > realCount ? ", plus sample entries" : "") + ".";

    if (results.length === 0) {
      empty.replaceChildren();
      const what = state.query ? "matching “" + state.query + "”" : "in this category";
      empty.appendChild(document.createTextNode("No listings " + what + " yet. Try another word, or "));
      const a = el("a", null, "add one");
      a.href = "#add";
      empty.appendChild(a);
      empty.appendChild(document.createTextNode("."));
      empty.hidden = false;
      count.textContent = "";
    } else {
      empty.hidden = true;
    }
  }

  function setUpSearch() {
    const input = document.getElementById("directory-search");
    input.addEventListener("input", function () {
      state.query = input.value.trim();
      renderListings();
    });
  }

  // ---------- station sign ----------

  // Shrink the town name until it fits on the sign. This keeps it on one
  // line on small phones and while the web font is still loading.
  function fitSign() {
    const name = document.querySelector(".sign__name");
    if (!name) return;
    name.style.fontSize = "";
    let size = parseFloat(window.getComputedStyle(name).fontSize);
    while (name.scrollWidth > name.clientWidth && size > 24) {
      size -= 2;
      name.style.fontSize = size + "px";
    }
  }

  // ---------- start ----------

  fitSign();
  window.addEventListener("resize", fitSign);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitSign);

  setUpLinks();
  renderEvents();
  renderFilters();
  setUpSearch();
  renderListings();
})();
