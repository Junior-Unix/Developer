"use strict";

const demoData = {
  stores: [
    { id: 1, name: "Café Andromeda", address: "Rua das Flores, 120" },
    { id: 2, name: "Mercado Central", address: "Av. Independência, 580" },
    { id: 3, name: "Padaria Pão Quente", address: "Rua Aurora, 42" }
  ],
  clients: [
    { id: 101, name: "Marina Costa", address: "Rua Ipê Amarelo, 85" },
    { id: 102, name: "Rafael Mendes", address: "Av. Brasil, 310" },
    { id: 103, name: "Julia Ferreira", address: "Rua do Sol, 17" }
  ],
  deliveries: [
    { id: 201, name: "Pedido #201", address: "Pedido recebido" },
    { id: 202, name: "Pedido #202", address: "Pedido aceito" },
    { id: 203, name: "Pedido #203", address: "Sendo preparado" },
    { id: 204, name: "Pedido #204", address: "Pronto para retirada" },
    { id: 205, name: "Pedido #205", address: "Motoboy se dirigindo ao restaurante" },
    { id: 206, name: "Pedido #206", address: "Pedido retirado" },
    { id: 207, name: "Pedido #207", address: "Pedido entregue" },
    { id: 208, name: "Pedido #208", address: "Pedido cancelado" }
  ]
};

const entityConfig = {
  stores: { title: "Lojas cadastradas", singular: "Loja", file: "loja.dat", table: "loja" },
  clients: { title: "Clientes cadastrados", singular: "Cliente", file: "clientes.dat", table: "clientes" },
  deliveries: { title: "Entregas cadastradas", singular: "Entrega", file: "transporte.dat", table: "transporte" }
};

const simulatorConfig = {
  "sim-client": {
    title: "Simulador de cliente",
    description: "Faça um pedido, acompanhe o andamento e cancele pedidos ainda não aceitos."
  },
  "sim-kitchen": {
    title: "Simulador de cozinha",
    description: "Aceite pedidos, inicie o preparo e avise quando estiverem prontos para retirada."
  },
  "sim-courier": {
    title: "Simulador de motoboy",
    description: "Aceite pedidos prontos, confirme a retirada no restaurante e finalize a entrega."
  }
};

const menuItems = [
  { name: "Combo clássico", price: 32 },
  { name: "Pizza marguerita", price: 42 },
  { name: "Hambúrguer artesanal", price: 35 },
  { name: "Suco natural", price: 9 }
];

const orderStatusDetails = {
  received: { label: "Pedido recebido", sector: "Recebimento", sectorIndex: 0, decision: "Recebido", decisionIndex: 0, remainingMinutes: 45 },
  accepted: { label: "Pedido aceito", sector: "Cozinha", sectorIndex: 1, decision: "Aceito", decisionIndex: 1, remainingMinutes: 40 },
  preparing: { label: "Sendo preparado", sector: "Cozinha", sectorIndex: 1, decision: "Aceito", decisionIndex: 1, remainingMinutes: 32 },
  ready: { label: "Pronto, aguardando entregador", sector: "Expedição", sectorIndex: 2, decision: "Aceito", decisionIndex: 1, remainingMinutes: 22 },
  courier_assigned: { label: "Motoboy se dirigindo ao restaurante", sector: "Expedição", sectorIndex: 2, decision: "Aceito", decisionIndex: 1, remainingMinutes: 18 },
  courier_at_store: { label: "Entregador no local", sector: "Expedição", sectorIndex: 2, decision: "Aceito", decisionIndex: 1, remainingMinutes: 15 },
  picked_up: { label: "Pedido retirado", sector: "Entrega", sectorIndex: 3, decision: "Aceito", decisionIndex: 1, remainingMinutes: 8 },
  delivered: { label: "Pedido entregue", sector: "Finalizado", sectorIndex: 4, decision: "Aceito", decisionIndex: 1, remainingMinutes: 0 },
  cancelled: { label: "Pedido cancelado", sector: "Cancelado", sectorIndex: 5, decision: "Cancelado", decisionIndex: 2, remainingMinutes: null }
};

const orderNextAction = {
  received: { responsible: "Cozinha", next: "Aceitar o pedido. O cliente ainda pode cancelar." },
  accepted: { responsible: "Cozinha", next: "Iniciar o preparo." },
  preparing: { responsible: "Cozinha", next: "Marcar o pedido como pronto para retirada." },
  ready: { responsible: "Motoboy", next: "Aceitar a entrega e se dirigir à loja." },
  courier_assigned: { responsible: "Motoboy", next: "Confirmar chegada ao restaurante." },
  courier_at_store: { responsible: "Motoboy", next: "Confirmar a retirada no restaurante." },
  picked_up: { responsible: "Motoboy", next: "Confirmar a entrega ao cliente." },
  delivered: { responsible: "Concluído", next: "Nenhuma. O pedido foi finalizado." },
  cancelled: { responsible: "Cancelado", next: "Nenhuma. O pedido foi encerrado." }
};

const initialOrderStatuses = [
  "received",
  "accepted",
  "preparing",
  "ready",
  "courier_assigned",
  "courier_at_store",
  "picked_up",
  "delivered",
  "cancelled"
];
let simulatedOrders = demoData.deliveries.map((delivery, index) => {
  const client = demoData.clients[index % demoData.clients.length];
  const item = menuItems[index % menuItems.length];
  return {
    id: delivery.id,
    customer: client.name,
    address: client.address,
    item: item.name,
    price: item.price,
    status: initialOrderStatuses[index]
  };
});

const records = {
  stores: [...demoData.stores],
  clients: [],
  deliveries: [...demoData.deliveries]
};
const dataSources = { stores: "demo", clients: null, deliveries: "demo" };
let currentView = "overview";
let simulatorMessage = "";
let graphClients = [];
let apiAvailable = false;
let catalogProducts = [];

const elements = {
  breadcrumb: document.querySelector("#breadcrumb-current"),
  title: document.querySelector("#page-title"),
  subtitle: document.querySelector("#page-subtitle"),
  recordTitle: document.querySelector("#records-title"),
  recordDescription: document.querySelector("#records-description"),
  tableHead: document.querySelector("#table-head"),
  recordsBody: document.querySelector("#records-body"),
  emptyState: document.querySelector("#empty-state"),
  tableFooter: document.querySelector("#table-footer"),
  search: document.querySelector("#search-input"),
  fileInput: document.querySelector("#file-input"),
  graph: document.querySelector("#delivery-graph"),
  clientForm: document.querySelector("#client-form"),
  clientFormPanel: document.querySelector("#client-form-panel"),
  clientName: document.querySelector("#client-name"),
  clientAddress: document.querySelector("#client-address"),
  clientFeedback: document.querySelector("#client-form-feedback"),
  clientDownload: document.querySelector("#download-client-file"),
  clockDetailsDialog: document.querySelector("#clock-details-dialog"),
  clockDetailsContent: document.querySelector("#clock-details-content"),
  simulator: document.querySelector("#simulator-section"),
  emptyTitle: document.querySelector("#empty-title"),
  emptyDescription: document.querySelector("#empty-description")
};
let clientDataBuffer = null;

function updateStageClocks() {
  document.querySelectorAll("[data-stage-clock]").forEach((clock) => {
    const startedAt = Date.parse(clock.dataset.stageClock || "");
    if (!Number.isFinite(startedAt)) {
      clock.textContent = "—";
      return;
    }

    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    const hours = String(Math.floor(elapsedSeconds / 3600)).padStart(2, "0");
    const minutes = String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, "0");
    const seconds = String(elapsedSeconds % 60).padStart(2, "0");
    clock.textContent = `${hours}:${minutes}:${seconds} neste status`;
  });
}

setInterval(updateStageClocks, 1000);

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function updateCounts() {
  document.querySelector("#store-count").textContent = records.stores.length;
  document.querySelector("#client-count").textContent = records.clients.length;
  document.querySelector("#delivery-count").textContent = simulatedOrders.length;
  document.querySelector("#connection-count").textContent = simulatedOrders.length;
  document.querySelector("#store-note").textContent = describeSource("stores");
  document.querySelector("#client-note").textContent = describeSource("clients");
  document.querySelector("#delivery-note").textContent = apiAvailable ? "Pedidos gravados em pedidos.dat" : "Simulação local";
}

function describeSource(entity) {
  const source = dataSources[entity];
  if (source === "demo") return "Dados de exemplo";
  if (source === "panel") return "Cadastro pelo painel";
  if (source) return `Arquivo ${source}`;
  return "Sem registros";
}

function renderGraph() {
  const width = 1100;
  const top = 48;
  const rowGap = 64;
  const clientX = 300;
  const clockX = 755;
  const clients = [];
  const clientIndexes = new Map();
  const orderRows = simulatedOrders.map((order, index) => {
    const key = JSON.stringify([order.customer, order.address]);
    if (!clientIndexes.has(key)) {
      clientIndexes.set(key, clients.length);
      clients.push({ name: order.customer, address: order.address, orders: [] });
    }
    const clientIndex = clientIndexes.get(key);
    clients[clientIndex].orders.push(order);
    return { order, clientIndex, originalIndex: index };
  }).sort((left, right) => left.clientIndex - right.clientIndex || left.originalIndex - right.originalIndex)
    .map(({ order, clientIndex }, index) => ({ order, clientIndex, y: top + index * rowGap }));
  graphClients = clients;
  const lastOrderY = top + Math.max(orderRows.length - 1, 0) * rowGap;
  const height = Math.max(220, lastOrderY + 40);
  const clientOrderYs = clients.map((_, clientIndex) => orderRows
    .filter((row) => row.clientIndex === clientIndex)
    .map((row) => row.y));
  const clientY = (index) => {
    const yPositions = clientOrderYs[index];
    return (yPositions[0] + yPositions[yPositions.length - 1]) / 2;
  };
  const parts = [
    `<text class="graph-column-label" x="${clientX - 28}" y="20" text-anchor="end">CLIENTES</text>`,
    `<text class="graph-column-label" x="${clockX}" y="20">PEDIDOS + RELÓGIO</text>`
  ];

  orderRows.forEach(({ clientIndex, y }) => {
    const sourceY = clientY(clientIndex);
    parts.push(`<line class="graph-edge-glow" x1="${clientX + 17}" y1="${sourceY}" x2="${clockX - 20}" y2="${y}"></line>`);
    parts.push(`<line class="graph-edge" x1="${clientX + 17}" y1="${sourceY}" x2="${clockX - 20}" y2="${y}"></line>`);
  });

  clients.forEach((client, index) => {
    const y = clientY(index);
    const ariaLabel = `Abrir estatísticas de ${client.name}`;
    parts.push(`<g class="graph-node client" role="button" tabindex="0" aria-haspopup="dialog" data-client-index="${index}" aria-label="${escapeHtml(ariaLabel)}"><title>${escapeHtml(ariaLabel)}</title><text x="${clientX - 28}" y="${y - 2}" text-anchor="end">${escapeHtml(client.name)}</text><text class="node-address" x="${clientX - 28}" y="${y + 13}" text-anchor="end">${escapeHtml(client.address)}</text><g class="graph-store-icon" transform="translate(${clientX - 12} ${y - 13})"><rect class="graph-store-hit" x="0" y="0" width="24" height="26"></rect><path d="M2 10 5 2h14l3 8M3 10h18v14H3zM9 24v-7h6v7M6 14h3m6 0h3"></path></g></g>`);
  });

  orderRows.forEach(({ order, y }) => {
    const metrics = getClockMetrics(order);
    const statusText = `${metrics.details.label} · ${metrics.eta}`;
    const sectorText = `Setor: ${metrics.details.sector} · Situação: ${metrics.details.decision}`;
    const ariaLabel = `Abrir detalhes do pedido #${order.id}, ${metrics.details.label}, ${metrics.eta}, ${metrics.details.sector}, ${metrics.details.decision}`;
    parts.push(`
      <g class="graph-node order-node" role="button" tabindex="0" aria-haspopup="dialog" data-order-id="${order.id}" aria-label="${escapeHtml(ariaLabel)}">
        <title>${escapeHtml(ariaLabel)}</title>
        <g class="graph-clock" transform="translate(${clockX} ${y})">
          <circle class="graph-clock-dial" cx="0" cy="0" r="17"></circle>
          ${Array.from({ length: 12 }, (_, index) => `<line class="clock-tick" x1="0" y1="-15" x2="0" y2="-12" transform="rotate(${index * 30})"></line>`).join("")}
          <line class="clock-hand-global" x1="0" y1="1" x2="0" y2="-13" transform="rotate(${metrics.globalAngle})"></line>
          <line class="clock-hand-sector" x1="0" y1="0" x2="0" y2="-9" transform="rotate(${metrics.sectorAngle})"></line>
          <line class="clock-hand-order-state" x1="0" y1="0" x2="0" y2="-6" transform="rotate(${metrics.orderStateAngle})"></line>
          <circle class="clock-center" cx="0" cy="0" r="1.5"></circle>
        </g>
        <text class="graph-order-status" x="${clockX + 29}" y="${y - 2}">#${escapeHtml(order.id)} · ${escapeHtml(statusText)}</text>
        <text class="graph-order-meta" x="${clockX + 29}" y="${y + 13}">${escapeHtml(sectorText)}</text>
      </g>`);
  });

  elements.graph.setAttribute("viewBox", `0 0 ${width} ${height}`);
  elements.graph.innerHTML = parts.join("");
  elements.graph.setAttribute("aria-label", `Grafo com ${orderRows.length} pedidos ligados aos seus clientes; cada relógio de pedido pode ser aberto para ver detalhes`);
}

function getClockMetrics(order) {
  const details = orderStatusDetails[order.status];
  const remaining = details.remainingMinutes;
  return {
    details,
    remaining,
    globalAngle: remaining === null ? 0 : (remaining % 60) * 6,
    sectorAngle: details.sectorIndex * 60,
    orderStateAngle: details.decisionIndex * 120,
    eta: order.status === "cancelled"
      ? "Pedido cancelado"
      : remaining === null ? "ETA não informada" : remaining === 0 ? "Concluído" : `${remaining} min restantes`
  };
}

function renderClockSvg(order, className = "delivery-clock") {
  const metrics = getClockMetrics(order);
  return `
    <svg class="${className}" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="clock-dial" cx="50" cy="50" r="44"></circle>
      ${Array.from({ length: 12 }, (_, index) => `<line class="clock-tick" x1="50" y1="8" x2="50" y2="14" transform="rotate(${index * 30} 50 50)"></line>`).join("")}
      <line class="clock-hand-global" x1="50" y1="51" x2="50" y2="10" transform="rotate(${metrics.globalAngle} 50 50)"></line>
      <line class="clock-hand-sector" x1="50" y1="50" x2="50" y2="23" transform="rotate(${metrics.sectorAngle} 50 50)"></line>
      <line class="clock-hand-order-state" x1="50" y1="50" x2="50" y2="31" transform="rotate(${metrics.orderStateAngle} 50 50)"></line>
      <circle class="clock-center" cx="50" cy="50" r="3"></circle>
    </svg>`;
}

function openClockDetails(orderId) {
  const order = simulatedOrders.find((candidate) => candidate.id === orderId);
  if (!order) return;

  const metrics = getClockMetrics(order);
  const details = metrics.details;
  const nextAction = orderNextAction[order.status];
  const remainingText = metrics.remaining === null
    ? "Sem ETA para pedido cancelado"
    : metrics.remaining === 0 ? "0 min · concluído" : `Aproximadamente ${metrics.remaining} min restantes`;
  const globalAngleText = metrics.remaining === null ? "Sem posição de ETA" : `${metrics.globalAngle}°`;

  document.querySelector("#detail-dialog-eyebrow").textContent = "ACOMPANHAMENTO DO PEDIDO";
  document.querySelector("#clock-detail-title").textContent = `Pedido #${order.id}`;
  elements.clockDetailsContent.innerHTML = `
    <div class="clock-detail-layout">
      <div class="clock-detail-dial">
        ${renderClockSvg(order, "delivery-clock delivery-clock-expanded")}
        <span>${escapeHtml(details.label)}</span>
      </div>
      <div class="clock-detail-information">
        <h3>Parâmetros do relógio</h3>
        <article class="clock-parameter clock-parameter-global">
          <h4>Ponteiro verde · status geral / ETA</h4>
          <strong>${escapeHtml(remainingText)}</strong>
          <p>Indica a previsão de tempo restante. A posição é calculada em uma escala demonstrativa de 60 minutos: ${escapeHtml(globalAngleText)}.</p>
        </article>
        <article class="clock-parameter clock-parameter-sector">
          <h4>Ponteiro amarelo · setor</h4>
          <strong>${escapeHtml(details.sector)}</strong>
          <p>Representa o setor atual do fluxo. Cada setor avança 60° no mostrador (posição atual: ${metrics.sectorAngle}°).</p>
        </article>
        <article class="clock-parameter clock-parameter-decision">
          <h4>Ponteiro vermelho · decisão</h4>
          <strong>${escapeHtml(details.decision)}</strong>
          <p>Mostra se o pedido está recebido, aceito ou cancelado (posição atual: ${metrics.orderStateAngle}°).</p>
        </article>
        <section class="clock-order-data">
          <h3>Dados e próxima etapa</h3>
          <dl>
            <div><dt>Cliente</dt><dd>${escapeHtml(order.customer)}</dd></div>
            <div><dt>Endereço</dt><dd>${escapeHtml(order.address)}</dd></div>
            <div><dt>Item</dt><dd>${escapeHtml(order.item)} · ${formatPrice(order.price)}</dd></div>
            <div><dt>Responsável agora</dt><dd>${escapeHtml(nextAction.responsible)}</dd></div>
            <div><dt>Próxima etapa</dt><dd>${escapeHtml(nextAction.next)}</dd></div>
          </dl>
        </section>
      </div>
    </div>
    <p class="clock-detail-note">${apiAvailable ? "Pedidos e etapas são gravados em pedidos.dat e sincronizados com a loja." : "Tempos e etapas são demonstrativos e ficam apenas nesta página."}</p>`;
  elements.clockDetailsDialog.showModal();
}

function openClientStatistics(clientIndex) {
  const client = graphClients[clientIndex];
  if (!client) return;

  const deliveredOrders = client.orders.filter((order) => order.status === "delivered");
  const cancelledOrders = client.orders.filter((order) => order.status === "cancelled");
  const activeOrders = client.orders.filter((order) => order.status !== "delivered" && order.status !== "cancelled");
  const deliveredValue = deliveredOrders.reduce((total, order) => total + order.price, 0);

  document.querySelector("#detail-dialog-eyebrow").textContent = "ESTATÍSTICAS DO CLIENTE";
  document.querySelector("#clock-detail-title").textContent = `Estatísticas: ${client.name}`;
  elements.clockDetailsContent.innerHTML = `
    <div class="client-detail-heading">
      <span>${escapeHtml(client.address)}</span>
      <span>${client.orders.length} ${client.orders.length === 1 ? "pedido vinculado" : "pedidos vinculados"}</span>
    </div>
    <div class="client-stat-grid">
      <article class="client-stat-card"><span>Total de pedidos</span><strong>${client.orders.length}</strong></article>
      <article class="client-stat-card"><span>Em andamento</span><strong>${activeOrders.length}</strong></article>
      <article class="client-stat-card"><span>Entregues</span><strong>${deliveredOrders.length}</strong></article>
      <article class="client-stat-card"><span>Cancelados</span><strong>${cancelledOrders.length}</strong></article>
      <article class="client-stat-card client-stat-revenue"><span>Valor entregue</span><strong>${formatPrice(deliveredValue)}</strong></article>
    </div>
    <section class="client-order-history">
      <h3>Pedidos deste cliente</h3>
      <div class="client-order-list">
        ${client.orders.map((order) => `
          <article class="client-order-row">
            <div><strong>Pedido #${escapeHtml(order.id)}</strong><span>${escapeHtml(order.item)}</span></div>
            <div><strong class="${order.status === "cancelled" ? "client-order-cancelled" : ""}">${escapeHtml(orderStatusDetails[order.status].label)}</strong><span>${formatPrice(order.price)}</span></div>
          </article>`).join("")}
      </div>
    </section>
    <p class="clock-detail-note">${apiAvailable ? "Estatísticas calculadas a partir dos pedidos salvos localmente." : "Estatísticas calculadas com os pedidos da simulação local; não representam dados persistidos."}</p>`;
  elements.clockDetailsDialog.showModal();
}

function formatPrice(price) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(price);
}

async function requestApi(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers }
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Falha na requisição (${response.status}).`);
  return result;
}

async function refreshBackendData() {
  const data = await requestApi("/api/bootstrap");
  const nextClients = data.clients.map((client) => ({
    id: client.id,
    name: client.name,
    address: client.address
  }));
  const nextOrders = data.orders.map((order) => ({
    ...order,
    item: order.item || order.items.map((item) => `${item.name} (${item.quantityMilli / 1000} ${item.unit})`).join(", "),
    price: order.totalCents / 100
  }));
  const clientsChanged = JSON.stringify(records.clients) !== JSON.stringify(nextClients);
  const ordersChanged = JSON.stringify(simulatedOrders) !== JSON.stringify(nextOrders);
  const productsChanged = JSON.stringify(catalogProducts) !== JSON.stringify(data.products);
  const wasConnected = apiAvailable;
  apiAvailable = true;
  catalogProducts = data.products;
  records.clients = nextClients;
  dataSources.clients = "clientes.dat";
  simulatedOrders = nextOrders;
  document.querySelector("#backend-state").textContent = "Dados sincronizados";
  document.querySelector("#graph-data-badge").lastChild.textContent = " Pedidos reais";
  if (!wasConnected || clientsChanged || ordersChanged) updateCounts();
  if (!wasConnected || ordersChanged) renderGraph();
  if (simulatorConfig[currentView] && (!wasConnected || ordersChanged || productsChanged)) {
    renderSimulator(currentView);
  } else if (currentView === "deliveries" && (!wasConnected || ordersChanged)) {
    renderOrdersTable();
  } else if (currentView === "clients" && (!wasConnected || clientsChanged)) {
    renderTable("clients");
  }
}

function renderOrderCard(order, action) {
  const details = orderStatusDetails[order.status];
  const actionButton = action
    ? `<button class="button button-secondary order-action ${action.danger ? "order-action-danger" : ""}" type="button" data-order-id="${order.id}" data-next-status="${action.next}">${escapeHtml(action.label)}</button>`
    : "";
  return `
    <article class="sim-order-card">
      <div class="sim-order-heading">
        <div><h3>Pedido #${escapeHtml(order.id)}</h3><span>${escapeHtml(order.customer)}</span></div>
        <span class="sim-order-status">${escapeHtml(details.label)}</span>
      </div>
      <p class="sim-order-item">${escapeHtml(order.item)} · ${formatPrice(order.price)}</p>
      <p class="sim-order-address">${escapeHtml(order.address)}</p>
      ${actionButton}
    </article>`;
}

function renderSimulator(view) {
  const config = simulatorConfig[view];
  if (!config) return;

  let content = "";
  if (view === "sim-client") {
    const orders = [...simulatedOrders].reverse().map((order) => renderOrderCard(
      order,
      order.status === "received" ? { next: "cancelled", label: "Cancelar pedido", danger: true } : null
    )).join("");
    const options = apiAvailable
      ? catalogProducts.map((item) => `<option value="${item.id}">${escapeHtml(item.name)} · ${formatPrice(item.priceCents / 100)} / ${escapeHtml(item.unit)}</option>`).join("")
      : menuItems.map((item, index) => `<option value="${index}">${escapeHtml(item.name)} · ${formatPrice(item.price)}</option>`).join("");
    content = `
      <div class="simulator-layout">
        <section class="simulator-panel">
          <h2>Fazer um pedido</h2>
          <form id="sim-order-form">
            <label>Nome do cliente<input name="customer" type="text" autocomplete="name" required></label>
            <label>Endereço de entrega<input name="address" type="text" autocomplete="street-address" required></label>
            <label>Escolha um produto<select name="item" required>${options}</select></label>
            <label>Quantidade<input name="quantity" type="number" min="${apiAvailable && catalogProducts[0]?.unit !== "kg" ? "1" : "0.25"}" step="${apiAvailable && catalogProducts[0]?.unit !== "kg" ? "1" : "0.25"}" value="${apiAvailable && catalogProducts[0]?.unit !== "kg" ? "1" : "0.5"}" required></label>
            <button class="button button-primary" type="submit">Enviar pedido à cozinha</button>
          </form>
        </section>
        <section class="simulator-panel">
          <div class="simulator-panel-heading"><h2>Pedidos e acompanhamento</h2><span>${simulatedOrders.length} no simulador</span></div>
          <div class="sim-order-list">${orders || '<p class="sim-empty">Ainda não há pedidos. Faça um pedido para começar.</p>'}</div>
        </section>
      </div>`;
  } else {
    const kitchenActions = {
      received: { next: "accepted", label: "Aceitar pedido" },
      accepted: { next: "preparing", label: "Iniciar preparo" },
      preparing: { next: "ready", label: "Marcar pronto para retirada" }
    };
    const courierActions = {
      ready: { next: "courier_assigned", label: "Aceitar entrega" },
      courier_assigned: { next: "picked_up", label: "Confirmar retirada" },
      picked_up: { next: "delivered", label: "Confirmar entrega" }
    };
    const availableStatuses = view === "sim-kitchen"
      ? ["received", "accepted", "preparing"]
      : ["ready", "courier_assigned", "picked_up"];
    const actions = view === "sim-kitchen" ? kitchenActions : courierActions;
    const orders = simulatedOrders
      .filter((order) => availableStatuses.includes(order.status))
      .map((order) => renderOrderCard(order, actions[order.status]))
      .join("");
    const emptyMessage = view === "sim-kitchen"
      ? "Nenhum pedido aguardando a cozinha. Crie um pedido no simulador de cliente."
      : "Nenhum pedido disponível para o motoboy. Avance um pedido pela cozinha.";
    content = `
      <section class="simulator-panel">
        <div class="simulator-panel-heading"><h2>Fila de pedidos</h2><span>${availableStatuses.filter((status) => simulatedOrders.some((order) => order.status === status)).length} etapas ativas</span></div>
        <div class="sim-order-list">${orders || `<p class="sim-empty">${emptyMessage}</p>`}</div>
      </section>`;
  }

  elements.simulator.innerHTML = `
    <div class="simulator-heading">
      <div><h2>${escapeHtml(config.title)}</h2><p>${escapeHtml(config.description)}</p></div>
      <span class="demo-badge"><span aria-hidden="true">●</span> ${apiAvailable ? "Dados persistidos" : "Simulação local"}</span>
    </div>
    <p class="simulator-message" role="status" aria-live="polite">${escapeHtml(simulatorMessage)}</p>
    ${content}
    <p class="simulator-footnote">${apiAvailable ? "Pedidos, clientes e mudanças de status são persistidos nos arquivos locais." : "Os pedidos são de demonstração e ficam apenas nesta página. Recarregar o navegador reinicia a simulação."}</p>`;
}

async function advanceSimulatedOrder(orderId, nextStatus) {
  const order = simulatedOrders.find((candidate) => candidate.id === orderId);
  if (!order) {
    simulatorMessage = `Pedido #${orderId} não encontrado.`;
    renderSimulator(currentView);
    return;
  }

  const allowedNextStates = {
    received: ["accepted", "cancelled"],
    accepted: ["preparing"],
    preparing: ["ready"],
    ready: ["courier_assigned"],
    courier_assigned: ["picked_up"],
    picked_up: ["delivered"],
    delivered: [],
    cancelled: []
  };
  if (!allowedNextStates[order.status].includes(nextStatus)) {
    simulatorMessage = "Essa etapa não pode ser aplicada ao estado atual do pedido.";
    renderSimulator(currentView);
    return;
  }

  if (apiAvailable) {
    try {
      await requestApi(`/api/orders/${order.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus })
      });
      await refreshBackendData();
    } catch (error) {
      simulatorMessage = `Não foi possível atualizar o pedido: ${error.message}`;
      renderSimulator(currentView);
      return;
    }
  } else {
    order.status = nextStatus;
  }
  simulatorMessage = `Pedido #${order.id}: ${orderStatusDetails[nextStatus].label}.`;
  updateCounts();
  renderGraph();
  renderSimulator(currentView);
}

function getVisibleRecords(entity) {
  const query = elements.search.value.trim().toLocaleLowerCase("pt-BR");
  return records[entity].filter((record) => `${record.name} ${record.address} ${record.id}`.toLocaleLowerCase("pt-BR").includes(query));
}

function renderTable(entity) {
  const config = entityConfig[entity];
  if (entity === "deliveries" && apiAvailable) {
    renderOrdersTable();
    return;
  }
  elements.emptyState.querySelector("#empty-import-button").hidden = false;
  const visible = getVisibleRecords(entity);
  const source = dataSources[entity];
  elements.recordTitle.textContent = config.title;
  if (source === "demo") {
    elements.recordDescription.textContent = `Exemplo visual. Importe ${config.file} para carregar seus registros.`;
  } else if (source === "panel") {
    elements.recordDescription.textContent = `Cadastro feito pelo painel. Salve o arquivo ${config.file} atualizado para usar no programa C.`;
  } else if (source) {
    elements.recordDescription.textContent = `Dados carregados de ${source}.`;
  } else {
    elements.recordDescription.textContent = `Nenhum registro cadastrado. Importe ${config.file} ou use Adicionar cliente.`;
  }
  elements.tableHead.innerHTML = "<tr><th>ÍNDICE</th><th>NOME</th><th>ENDEREÇO / STATUS</th><th>STATUS</th></tr>";
  elements.recordsBody.innerHTML = visible.map((record) => `
    <tr>
      <td>${escapeHtml(record.id)}</td>
      <td class="record-name">${escapeHtml(record.name)}</td>
      <td>${escapeHtml(record.address || "Endereço não informado")}</td>
      <td><span class="record-badge">Disponível</span></td>
    </tr>`).join("");
  elements.emptyState.hidden = visible.length > 0;
  elements.tableHead.parentElement.hidden = visible.length === 0;
  if (visible.length === 0 && records[entity].length > 0) {
    elements.emptyTitle.textContent = "Nenhum resultado encontrado";
    elements.emptyDescription.textContent = "Tente buscar por outro nome, endereço ou índice.";
  } else if (entity === "clients") {
    elements.emptyTitle.textContent = "Nenhum cliente cadastrado";
    elements.emptyDescription.textContent = "Use Adicionar cliente para cadastrar o primeiro.";
  } else {
    elements.emptyTitle.textContent = "Nenhum registro para mostrar";
    elements.emptyDescription.textContent = `Importe ${config.file} para carregar os dados.`;
  }
  elements.tableFooter.textContent = `${visible.length} ${visible.length === 1 ? config.singular.toLocaleLowerCase("pt-BR") : `${config.singular.toLocaleLowerCase("pt-BR")}s`}${elements.search.value ? " encontrados" : ""}`;
}

function renderOrdersTable() {
  const query = elements.search.value.trim().toLocaleLowerCase("pt-BR");
  const orders = simulatedOrders.filter((order) =>
    `${order.id} ${order.customer} ${order.address} ${order.item} ${orderStatusDetails[order.status].label}`
      .toLocaleLowerCase("pt-BR").includes(query)
  );
  const actions = {
    received: { next: "accepted", label: "Aceitar" },
    accepted: { next: "preparing", label: "Iniciar preparo" },
    preparing: { next: "ready", label: "Marcar pronto" },
    ready: { next: "courier_assigned", label: "Acionar entregador" },
    courier_assigned: { next: "courier_at_store", label: "Confirmar chegada" },
    courier_at_store: { next: "picked_up", label: "Confirmar retirada" },
    picked_up: { next: "delivered", label: "Confirmar entrega" }
  };
  elements.recordTitle.textContent = "Pedidos da loja";
  elements.recordDescription.textContent = "Pedidos gravados em pedidos.dat. Avance o fluxo ou use os simuladores de cozinha e motoboy.";
  elements.tableHead.innerHTML = "<tr><th>PEDIDO</th><th>CLIENTE</th><th>ITENS</th><th>TOTAL</th><th>STATUS</th><th>PRÓXIMA ETAPA</th></tr>";
  elements.recordsBody.innerHTML = orders.map((order) => {
    const action = actions[order.status];
    return `
      <tr>
        <td>#${escapeHtml(order.id)}</td>
        <td class="record-name">${escapeHtml(order.customer)}</td>
        <td>${escapeHtml(order.item)}</td>
        <td>${formatPrice(order.price)}</td>
        <td><span class="record-badge">${escapeHtml(orderStatusDetails[order.status].label)}</span><br><span class="order-stage-clock" data-stage-clock="${escapeHtml(order.statusChangedAt || order.createdAt || "")}">—</span></td>
        <td>${action ? `<button class="button button-secondary table-order-action" type="button" data-order-id="${order.id}" data-next-status="${action.next}">${escapeHtml(action.label)}</button>` : "—"}</td>
      </tr>`;
  }).join("");
  elements.emptyState.hidden = orders.length > 0;
  elements.tableHead.parentElement.hidden = orders.length === 0;
  elements.emptyTitle.textContent = query ? "Nenhum pedido encontrado" : "Ainda não há pedidos";
  elements.emptyDescription.textContent = query
    ? "Tente buscar por outro número, cliente ou item."
    : "Pedidos fechados na loja aparecerão aqui.";
  elements.emptyState.querySelector("#empty-import-button").hidden = true;
  elements.tableFooter.textContent = `${orders.length} ${orders.length === 1 ? "pedido" : "pedidos"}${query ? " encontrados" : ""}`;
}

function setView(view) {
  currentView = view;
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view && button.classList.contains("nav-button"));
  });
  const overview = view === "overview";
  const simulator = simulatorConfig[view];
  const entity = overview ? "stores" : simulator ? null : view;
  const heading = overview ? "Visão geral" : simulator ? simulator.title : entityConfig[entity].title;
  elements.breadcrumb.textContent = heading;
  elements.title.textContent = heading;
  elements.subtitle.textContent = overview
    ? "Acompanhe lojas, clientes e conexões de entrega em um só lugar."
    : simulator ? simulator.description : `Consulte os registros de ${entityConfig[entity].title.toLocaleLowerCase("pt-BR")}.`;
  document.querySelector("#graph-section").hidden = !(overview || view === "deliveries" || simulator);
  document.querySelector("#stats-grid").hidden = Boolean(simulator);
  document.querySelector("#records-section").hidden = Boolean(simulator);
  elements.simulator.hidden = !simulator;
  document.querySelector("#import-button").hidden = Boolean(simulator);
  document.querySelector("#create-client-button").hidden = view !== "clients";
  if (view !== "clients") elements.clientFormPanel.hidden = true;
  elements.search.value = "";
  if (simulator) {
    renderSimulator(view);
  } else {
    renderTable(entity);
    document.querySelector("#import-button").setAttribute("aria-label", `Importar dados de ${entityConfig[entity].title.toLocaleLowerCase("pt-BR")}`);
  }
}

function decodeFixedText(bytes) {
  const end = bytes.indexOf(0);
  const text = new TextDecoder("utf-8", { fatal: false }).decode(end === -1 ? bytes : bytes.subarray(0, end));
  return text.replace(/\0/g, "").trim();
}

async function importFile(file) {
  const entity = currentView === "overview" ? "stores" : currentView;
  const config = entityConfig[entity];
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const recordSize = 304;

  if (bytes.length % recordSize !== 0) {
    throw new Error(`O arquivo não corresponde ao formato esperado (${recordSize} bytes por registro).`);
  }

  const view = new DataView(buffer);
  const imported = [];
  for (let offset = 0; offset < bytes.length; offset += recordSize) {
    imported.push({
      id: view.getInt32(offset, true),
      name: decodeFixedText(bytes.subarray(offset + 4, offset + 104)),
      address: decodeFixedText(bytes.subarray(offset + 104, offset + 304))
    });
  }
  records[entity] = imported;
  dataSources[entity] = file.name;
  updateCounts();
  renderGraph();
  renderTable(entity);
  elements.recordDescription.textContent = `Dados carregados de ${file.name}.`;
}

function serializeClients() {
  const recordSize = 304;
  const buffer = new ArrayBuffer(records.clients.length * recordSize);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const encoder = new TextEncoder();

  records.clients.forEach((client, index) => {
    const offset = index * recordSize;
    const name = encoder.encode(client.name);
    const address = encoder.encode(client.address);
    if (name.length >= 100 || address.length >= 200) {
      throw new Error("O nome ou endereço excede o tamanho aceito pelo programa C.");
    }
    view.setInt32(offset, client.id, true);
    bytes.set(name, offset + 4);
    bytes.set(address, offset + 104);
  });
  return buffer;
}

function prepareClientDownload(buffer) {
  clientDataBuffer = buffer;
  elements.clientDownload.hidden = false;
}

async function saveClientFile() {
  if (!clientDataBuffer) return;
  try {
    if (typeof window.showSaveFilePicker === "function") {
      const handle = await window.showSaveFilePicker({
        suggestedName: "clientes.dat",
        types: [{ description: "Arquivo de clientes", accept: { "application/octet-stream": [".dat"] } }]
      });
      const writable = await handle.createWritable();
      await writable.write(clientDataBuffer);
      await writable.close();
      elements.clientFeedback.textContent = "clientes.dat salvo. O programa C poderá ler o arquivo nessa pasta.";
    } else {
      const url = URL.createObjectURL(new Blob([clientDataBuffer], { type: "application/octet-stream" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "clientes.dat";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      elements.clientFeedback.textContent = "Download de clientes.dat iniciado. Coloque o arquivo na pasta do programa C.";
    }
    elements.clientFeedback.classList.add("success");
  } catch (error) {
    elements.clientFeedback.classList.remove("success");
    elements.clientFeedback.textContent = error.name === "AbortError"
      ? "Salvamento cancelado. Use Salvar clientes.dat atualizado quando quiser."
      : `Não foi possível salvar clientes.dat: ${error.message}`;
  }
}

async function submitClient(event) {
  event.preventDefault();
  elements.clientFeedback.classList.remove("success");
  elements.clientFeedback.textContent = "";

  const name = elements.clientName.value.trim();
  const address = elements.clientAddress.value.trim();
  const encoder = new TextEncoder();
  if (!name || !address) {
    elements.clientFeedback.textContent = "Preencha o nome e o endereço do cliente.";
    return;
  }
  if (encoder.encode(name).length >= 100 || encoder.encode(address).length >= 200) {
    elements.clientFeedback.textContent = "Nome e endereço devem caber nos campos do arquivo .dat.";
    return;
  }

  if (apiAvailable) {
    try {
      await requestApi("/api/clients", {
        method: "POST",
        body: JSON.stringify({ name, address })
      });
      elements.clientForm.reset();
      elements.clientDownload.hidden = true;
      clientDataBuffer = null;
      elements.clientFeedback.classList.add("success");
      elements.clientFeedback.textContent = "Cliente cadastrado em clientes.dat.";
      await refreshBackendData();
    } catch (error) {
      elements.clientFeedback.textContent = `Não foi possível cadastrar o cliente: ${error.message}`;
    }
    return;
  }

  const highestId = records.clients.reduce((highest, client) => Math.max(highest, client.id), 0);
  if (highestId >= 2147483647) {
    elements.clientFeedback.textContent = "Não há mais índices disponíveis para clientes.";
    return;
  }

  const previousSource = dataSources.clients;
  const previousBuffer = clientDataBuffer;
  if (previousSource === "demo") records.clients = [];
  records.clients.push({ id: highestId + 1, name, address });
  try {
    const buffer = serializeClients();
    prepareClientDownload(buffer);
    dataSources.clients = "panel";
    elements.clientForm.reset();
    updateCounts();
    renderTable("clients");
    elements.clientFeedback.classList.add("success");
    elements.clientFeedback.textContent = "Cliente cadastrado. Salve o clientes.dat atualizado na pasta do programa C.";
    elements.clientName.focus();
  } catch (error) {
    records.clients.pop();
    dataSources.clients = previousSource;
    clientDataBuffer = previousBuffer;
    elements.clientFeedback.textContent = `Não foi possível gerar clientes.dat: ${error.message}`;
  }
}

document.querySelectorAll(".nav-button, .record-actions [data-view]").forEach((button) => {
  button.addEventListener("click", () => setView(button.dataset.view));
});

document.querySelector("#create-client-button").addEventListener("click", () => {
  elements.clientFormPanel.hidden = false;
  elements.clientFeedback.textContent = "";
  elements.clientName.focus();
});
document.querySelector("#close-client-form").addEventListener("click", () => {
  elements.clientFormPanel.hidden = true;
});
document.querySelector("#cancel-client-form").addEventListener("click", () => {
  elements.clientForm.reset();
  elements.clientFormPanel.hidden = true;
});
elements.clientForm.addEventListener("submit", submitClient);
elements.clientDownload.addEventListener("click", saveClientFile);
elements.graph.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const clientNode = event.target.closest(".client[data-client-index]");
  if (clientNode) {
    openClientStatistics(Number(clientNode.dataset.clientIndex));
    return;
  }
  const orderNode = event.target.closest(".order-node[data-order-id]");
  if (!orderNode) return;
  openClockDetails(Number(orderNode.dataset.orderId));
});
elements.graph.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  if (!(event.target instanceof Element)) return;
  const clientNode = event.target.closest(".client[data-client-index]");
  if (clientNode) {
    event.preventDefault();
    openClientStatistics(Number(clientNode.dataset.clientIndex));
    return;
  }
  const orderNode = event.target.closest(".order-node[data-order-id]");
  if (!orderNode) return;
  event.preventDefault();
  openClockDetails(Number(orderNode.dataset.orderId));
});
document.querySelector("#close-clock-details").addEventListener("click", () => {
  elements.clockDetailsDialog.close();
});
elements.clockDetailsDialog.addEventListener("click", (event) => {
  if (event.target === elements.clockDetailsDialog) elements.clockDetailsDialog.close();
});

document.querySelector("#import-button").addEventListener("click", () => elements.fileInput.click());
document.querySelector("#empty-import-button").addEventListener("click", () => elements.fileInput.click());
elements.fileInput.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    await importFile(file);
  } catch (error) {
    window.alert(`Não foi possível importar ${file.name}: ${error.message}`);
  } finally {
    elements.fileInput.value = "";
  }
});
elements.search.addEventListener("input", () => {
  if (simulatorConfig[currentView]) return;
  renderTable(currentView === "overview" ? "stores" : currentView);
});
elements.recordsBody.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("button[data-order-id][data-next-status]");
  if (!(button instanceof HTMLButtonElement)) return;
  advanceSimulatedOrder(Number(button.dataset.orderId), button.dataset.nextStatus);
});
elements.simulator.addEventListener("change", (event) => {
  if (!(event.target instanceof HTMLSelectElement) || event.target.name !== "item" || !apiAvailable) return;
  const product = catalogProducts.find((candidate) => candidate.id === Number(event.target.value));
  const quantity = elements.simulator.querySelector('input[name="quantity"]');
  if (!product || !quantity) return;
  const wholeUnits = product.unit !== "kg";
  quantity.min = wholeUnits ? "1" : "0.25";
  quantity.step = wholeUnits ? "1" : "0.25";
  quantity.value = wholeUnits ? "1" : "0.5";
});
elements.simulator.addEventListener("submit", async (event) => {
  if (!(event.target instanceof HTMLFormElement) || event.target.id !== "sim-order-form") return;
  event.preventDefault();
  const formData = new FormData(event.target);
  const customer = String(formData.get("customer") || "").trim();
  const address = String(formData.get("address") || "").trim();
  const itemId = Number(formData.get("item"));
  if (!customer || !address || !Number.isInteger(itemId)) {
    simulatorMessage = "Preencha o nome, o endereço e selecione um item válido.";
    renderSimulator("sim-client");
    return;
  }

  if (apiAvailable) {
    const product = catalogProducts.find((candidate) => candidate.id === itemId);
    const quantity = Number(formData.get("quantity"));
    const wholeUnits = product?.unit !== "kg";
    if (!product || !Number.isFinite(quantity) || quantity <= 0 ||
        (wholeUnits ? !Number.isInteger(quantity) : !Number.isInteger(quantity * 4))) {
      simulatorMessage = "Informe um produto e uma quantidade válida para sua unidade.";
      renderSimulator("sim-client");
      return;
    }
    try {
      const client = await requestApi("/api/clients", {
        method: "POST",
        body: JSON.stringify({ name: customer, address })
      });
      const order = await requestApi("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          clientId: client.id,
          items: [{
            productId: product.id,
            quantityMilli: Math.round(quantity * 1000)
          }]
        })
      });
      simulatorMessage = `Pedido #${order.id} enviado à cozinha.`;
      await refreshBackendData();
    } catch (error) {
      simulatorMessage = `Não foi possível registrar o pedido: ${error.message}`;
    }
    renderSimulator("sim-client");
    return;
  }

  if (!menuItems[itemId]) {
    simulatorMessage = "Selecione um item válido.";
    renderSimulator("sim-client");
    return;
  }
  const item = menuItems[itemId];
  const nextId = simulatedOrders.reduce((highest, order) => Math.max(highest, order.id), 200) + 1;
  simulatedOrders.push({
    id: nextId,
    customer,
    address,
    item: item.name,
    price: item.price,
    status: "received"
  });
  simulatorMessage = `Pedido #${nextId} enviado à cozinha.`;
  updateCounts();
  renderGraph();
  renderSimulator("sim-client");
});
elements.simulator.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("button[data-order-id][data-next-status]");
  if (!(button instanceof HTMLButtonElement)) return;
  advanceSimulatedOrder(Number(button.dataset.orderId), button.dataset.nextStatus);
});

updateCounts();
renderGraph();
setView("overview");
if (window.location.protocol === "http:" || window.location.protocol === "https:") {
  refreshBackendData().catch((error) => {
    document.querySelector("#backend-state").textContent = `Demonstração: ${error.message}`;
  });
  window.setInterval(() => {
    refreshBackendData().catch((error) => {
      document.querySelector("#backend-state").textContent = `Sem sincronização: ${error.message}`;
    });
  }, 3000);
}
