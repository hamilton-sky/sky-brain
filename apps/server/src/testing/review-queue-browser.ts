export function checkBrowser() {
  const observe = () => {
    if (location.pathname.startsWith("/a/")) {
      const row = [...document.querySelectorAll(".approval-item")].find(
        (item) => item.querySelector(".t")?.textContent === "Archive format",
      );
      const details = row?.querySelector<HTMLDetailsElement>(
        "details.approval-proposal",
      );
      if (!details || document.body.dataset.fixtureReview) return;
      const closed = !details.open;
      details.querySelector("summary")?.click();
      const body = details.querySelector("p")?.textContent?.trim();
      const source = details.querySelector("a")?.getAttribute("href");
      document.body.dataset.fixtureReview =
        closed &&
        details.open &&
        body === "Use TSV for internal archives." &&
        source === "https://example.test/archive-format"
          ? "proposal"
          : "incorrect";
      return;
    }

    const groups = document.querySelectorAll<HTMLDetailsElement>(
      "details.approval-group",
    );
    const group = groups[0];
    const first = document.querySelector(".approval h2");
    if (!group || !first || document.body.dataset.fixtureReview) return;
    group.open = true;
    const cards = group.querySelectorAll(".approval");
    const print = [...document.querySelectorAll(".approval")].find(
      (card) =>
        card.querySelector("h2")?.textContent === "Print layout approval",
    );
    const conflict = document.querySelector(".approval-conflict");
    if (
      groups.length !== 1 ||
      cards.length !== 2 ||
      first.textContent !== "Switch public exports to TSV" ||
      conflict?.closest(".approval")?.querySelector("input")?.checked !==
        false ||
      print?.querySelectorAll("input:disabled").length !== 1 ||
      !document.querySelector("del")?.textContent?.includes("Keep CSV") ||
      !document.querySelector("ins")?.textContent?.includes("Use TSV")
    ) {
      document.body.dataset.fixtureReview = "incorrect";
      return;
    }
    document.body.dataset.fixtureReview = "ready";
    if (new URL(location.href).searchParams.has("submit")) {
      const checkbox = [...cards]
        .find(
          (card) =>
            card.querySelector("h2")?.textContent ===
            "Examples follow-up and archive decision",
        )
        ?.querySelector<HTMLInputElement>(".approval-check");
      const printSubmit = print?.querySelector<HTMLButtonElement>(
        ".approval-actions button",
      );
      checkbox?.click();
      const alternate = [...document.querySelectorAll(".approval")].find(
        (card) =>
          card.querySelector("h2")?.textContent ===
            "Examples follow-up and archive decision" &&
          card.textContent?.includes("Archive format"),
      );
      alternate
        ?.querySelector<HTMLButtonElement>(".approval-reject-one")
        ?.click();
      setTimeout(() => {
        alternate
          ?.querySelector<HTMLButtonElement>(".approval-actions button")
          ?.click();
        const wait = setInterval(() => {
          if (alternate?.querySelector(".approval-check")) return;
          clearInterval(wait);
          printSubmit?.click();
          document.body.dataset.fixtureReview = "sending-print";
          const finished = setInterval(() => {
            if (print?.querySelector(".approval-check")) return;
            clearInterval(finished);
            document.body.dataset.fixtureReview = "submitted";
          }, 30);
        }, 30);
      }, 30);
    }
  };
  new MutationObserver(observe).observe(document.getElementById("root")!, {
    childList: true,
    subtree: true,
  });
}
