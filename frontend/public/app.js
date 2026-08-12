const state = {
  session: null,
  customers: [],
  selectedCustomerId: null,
  selectedCustomer: null,
  tickets: []
};

const el = {
  sessionUser: document.querySelector("#session-user"),
  loginLink: document.querySelector("#login-link"),
  logoutButton: document.querySelector("#logout-button"),
  refreshCustomers: document.querySelector("#refresh-customers"),
  searchForm: document.querySelector("#search-form"),
  customerSearch: document.querySelector("#customer-search"),
  createCustomerForm: document.querySelector("#create-customer-form"),
  newCustomerName: document.querySelector("#new-customer-name"),
  customerList: document.querySelector("#customer-list"),
  emptyState: document.querySelector("#empty-state"),
  customerWorkspace: document.querySelector("#customer-workspace"),
  customerName: document.querySelector("#customer-name"),
  customerProfile: document.querySelector("#customer-profile"),
  renameForm: document.querySelector("#rename-form"),
  renameInput: document.querySelector("#rename-input"),
  profileForm: document.querySelector("#profile-form"),
  profileEmail: document.querySelector("#profile-email"),
  profileMarketing: document.querySelector("#profile-marketing"),
  ticketForm: document.querySelector("#ticket-form"),
  ticketDescription: document.querySelector("#ticket-description"),
  statusFilter: document.querySelector("#status-filter"),
  tagFilter: document.querySelector("#tag-filter"),
  applyTicketFilter: document.querySelector("#apply-ticket-filter"),
  ticketList: document.querySelector("#ticket-list"),
  toast: document.querySelector("#toast")
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const text = await response.text();
    if (response.status === 401) {
      renderSession();
    }
    throw new Error(text || `${response.status} ${response.statusText}`);
  }

  if (response.status === 204 || response.headers.get("content-length") === "0") {
    return null;
  }

  return response.json();
}

async function loadSession() {
  const response = await fetch("/session");
  state.session = await response.json();
  renderSession();
  return state.session;
}

function renderSession() {
  const authenticated = Boolean(state.session?.authenticated);
  el.sessionUser.textContent = authenticated
    ? `Signed in as ${state.session.principal || "authenticated user"}`
    : "Not signed in";
  el.loginLink.classList.toggle("hidden", authenticated);
  el.logoutButton.classList.toggle("hidden", !authenticated);
}

function showToast(message, isError = false) {
  el.toast.textContent = message;
  el.toast.classList.toggle("error", isError);
  el.toast.classList.remove("hidden");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => el.toast.classList.add("hidden"), 3200);
}

function customerPageContent(page) {
  return Array.isArray(page) ? page : page.content || [];
}

async function loadCustomers(name = el.customerSearch.value.trim()) {
  const params = new URLSearchParams({ size: "50", sort: "displayName,asc" });
  if (name) params.set("name", name);

  const page = await api(`/api/customers?${params}`);
  state.customers = customerPageContent(page);
  renderCustomers();

  if (state.selectedCustomerId && !state.customers.some((customer) => customer.id === state.selectedCustomerId)) {
    clearSelection();
  }
}

async function selectCustomer(customerId) {
  state.selectedCustomerId = customerId;
  const [customer, tickets] = await Promise.all([
    api(`/api/customers/${customerId}`),
    loadTickets(customerId, false)
  ]);
  state.selectedCustomer = customer;
  state.tickets = tickets;
  renderCustomerWorkspace();
  renderCustomers();
}

async function loadTickets(customerId = state.selectedCustomerId, update = true) {
  if (!customerId) return [];

  const params = new URLSearchParams();
  if (el.statusFilter.value) params.set("status", el.statusFilter.value);
  if (el.tagFilter.value.trim()) params.set("tag", el.tagFilter.value.trim());

  const tickets = await api(`/api/customers/${customerId}/tickets?${params}`);
  if (update) {
    state.tickets = tickets;
    renderTickets();
  }
  return tickets;
}

function clearSelection() {
  state.selectedCustomerId = null;
  state.selectedCustomer = null;
  state.tickets = [];
  el.emptyState.classList.remove("hidden");
  el.customerWorkspace.classList.add("hidden");
}

function renderCustomers() {
  el.customerList.replaceChildren(
    ...state.customers.map((customer) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.className = `list-item ${customer.id === state.selectedCustomerId ? "active" : ""}`;
      button.type = "button";
      button.innerHTML = `<span>${escapeHtml(customer.displayName)}</span><small>#${customer.id}</small>`;
      button.addEventListener("click", () => run(() => selectCustomer(customer.id)));
      item.append(button);
      return item;
    })
  );
}

function renderCustomerWorkspace() {
  const customer = state.selectedCustomer;
  if (!customer) return;

  el.emptyState.classList.add("hidden");
  el.customerWorkspace.classList.remove("hidden");
  el.customerName.textContent = customer.displayName;
  el.renameInput.value = customer.displayName;
  el.profileEmail.value = customer.emailAddress || "";
  el.profileMarketing.checked = Boolean(customer.marketingOptIn);
  el.customerProfile.textContent = customer.emailAddress
    ? `${customer.emailAddress} | Marketing ${customer.marketingOptIn ? "enabled" : "disabled"}`
    : "No profile yet";
  renderTickets();
}

function renderTickets() {
  if (!state.tickets.length) {
    const empty = document.createElement("li");
    empty.className = "empty-list";
    empty.textContent = "No tickets match the current view.";
    el.ticketList.replaceChildren(empty);
    return;
  }

  el.ticketList.replaceChildren(
    ...state.tickets.map((ticket) => {
      const item = document.createElement("li");
      item.className = "ticket-card";
      item.innerHTML = `
        <div class="ticket-main">
          <span class="status ${ticket.status.toLowerCase()}">${formatStatus(ticket.status)}</span>
          <p>${escapeHtml(ticket.description)}</p>
        </div>
        <div class="ticket-actions">
          <button data-action="start-work">Start</button>
          <button data-action="resolve">Resolve</button>
          <button data-action="reopen">Reopen</button>
          <button data-action="close">Close</button>
          <button data-action="delete" class="danger">Delete</button>
        </div>
        <form class="tag-form">
          <input placeholder="Add tag" maxlength="50" />
          <button type="submit">Add Tag</button>
        </form>
      `;

      item.querySelectorAll("[data-action]").forEach((button) => {
        button.addEventListener("click", () => run(() => handleTicketAction(ticket.id, button.dataset.action)));
      });

      item.querySelector(".tag-form").addEventListener("submit", (event) => {
        event.preventDefault();
        const input = event.currentTarget.querySelector("input");
        const tagName = input.value.trim();
        if (tagName) {
          run(async () => {
            await api(`/api/customers/${state.selectedCustomerId}/tickets/${ticket.id}/tags`, {
              method: "POST",
              body: JSON.stringify({ tagName })
            });
            input.value = "";
            await loadTickets();
            showToast("Tag added");
          });
        }
      });

      return item;
    })
  );
}

async function handleTicketAction(ticketId, action) {
  const base = `/api/customers/${state.selectedCustomerId}/tickets/${ticketId}`;
  if (action === "delete") {
    await api(base, { method: "DELETE" });
  } else {
    await api(`${base}/${action}`, { method: "POST" });
  }
  await loadTickets();
  showToast("Ticket updated");
}

function formatStatus(status) {
  return status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function run(task) {
  try {
    await task();
  } catch (error) {
    showToast(error instanceof Error ? error.message : "Something went wrong", true);
  }
}

el.logoutButton.addEventListener("click", () => {
  run(async () => {
    const response = await fetch("/logout", { method: "POST" });
    const body = await response.json();
    window.location.assign(body.logoutUrl || "/");
  });
});

el.refreshCustomers.addEventListener("click", () => run(() => loadCustomers()));
el.searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  run(() => loadCustomers());
});

el.createCustomerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    await api("/api/customers", {
      method: "POST",
      body: JSON.stringify({ displayName: el.newCustomerName.value.trim() })
    });
    el.newCustomerName.value = "";
    await loadCustomers();
    showToast("Customer created");
  });
});

el.renameForm.addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    await api(`/api/customers/${state.selectedCustomerId}/display-name`, {
      method: "PUT",
      body: JSON.stringify({ displayName: el.renameInput.value.trim() })
    });
    await selectCustomer(state.selectedCustomerId);
    await loadCustomers();
    showToast("Customer renamed");
  });
});

el.profileForm.addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    const body = JSON.stringify({
      emailAddress: el.profileEmail.value.trim(),
      marketingOptIn: el.profileMarketing.checked
    });
    const hasProfile = Boolean(state.selectedCustomer.emailAddress);
    await api(`/api/customers/${state.selectedCustomerId}/profile${hasProfile ? "/email" : ""}`, {
      method: hasProfile ? "PUT" : "POST",
      body: hasProfile ? JSON.stringify({ emailAddress: el.profileEmail.value.trim() }) : body
    });
    await selectCustomer(state.selectedCustomerId);
    showToast("Profile saved");
  });
});

el.ticketForm.addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    await api(`/api/customers/${state.selectedCustomerId}/tickets`, {
      method: "POST",
      body: JSON.stringify({ description: el.ticketDescription.value.trim() })
    });
    el.ticketDescription.value = "";
    await loadTickets();
    showToast("Ticket raised");
  });
});

el.applyTicketFilter.addEventListener("click", () => run(() => loadTickets()));

run(async () => {
  const session = await loadSession();
  if (session.authenticated) {
    await loadCustomers();
  }
});
