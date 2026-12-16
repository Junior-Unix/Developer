"use strict";

const statusLabels = {
  received: "Pedido recebido",
  accepted: "Pedido aceito",
  preparing: "Sendo preparado",
  ready: "Pronto para retirada",
  courier_assigned: "Motoboy a caminho da loja",
  courier_at_store: "Entregador chegou à loja",
  picked_up: "Pedido retirado",
  delivered: "Pedido entregue",
  cancelled: "Pedido cancelado"
};

const elements = {
  customerForm: document.querySelector("#customer-form"),
  customerInfo: document.querySelector("#customer-info"),
  customerFeedback: document.querySelector("#customer-feedback"),
  catalog: document.querySelector("#catalog"),
  productCount: document.querySelector("#product-count"),
  cartItems: document.querySelector("#cart-items"),
  cartTotal: document.querySelector("#cart-total"),
  checkout: document.querySelector("#checkout-button"),
  checkoutFeedback: document.querySelector("#checkout-feedback"),
  orders: document.querySelector("#customer-orders"),
  simulationForm: document.querySelector("#simulation-form"),
  simulationFeedback: document.querySelector("#simulation-feedback")
};

let products = [];
let currentClient = null;
let orders = [];
const cart = new Map();

function formatPrice(cents) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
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

function productById(productId) {
  return products.find((product) => product.id === Number(productId));
}

function productInputQuantity(product, value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (product.unit === "kg") {
    if (!Number.isInteger(amount * 4)) return 0;
    return Math.round(amount * 1000);
  }
  if (!Number.isInteger(amount)) return 0;
  return amount * 1000;
}

function displayQuantity(quantityMilli, unit) {
  if (unit === "kg") return `${(quantityMilli / 1000).toLocaleString("pt-BR")} kg`;
  return `${quantityMilli / 1000} ${unit}`;
}

function renderCatalog() {
  elements.productCount.textContent = `${products.length} produtos`;
  elements.catalog.innerHTML = products.map((product) => {
    const disabled = !currentClient || product.stockMilli <= 0;
    const minimum = product.unit === "kg" ? "0.25" : "1";
    const step = product.unit === "kg" ? "0.25" : "1";
    const defaultQuantity = product.unit === "kg" ? "0.5" : "1";
    const stockText = product.unit === "kg"
      ? `${(product.stockMilli / 1000).toLocaleString("pt-BR")} kg disponíveis`
      : `${Math.floor(product.stockMilli / 1000)} ${product.unit} disponíveis`;
    return `
      <article class="product-card">
        <div><p class="product-category">${escapeHtml(product.category)}</p><h3>${escapeHtml(product.name)}</h3></div>
        <p class="product-price">${formatPrice(product.priceCents)} <small>/ ${escapeHtml(product.unit)}</small></p>
        <p class="market-reference">CEASA ref.: ${formatPrice(product.marketReferenceCents)} / ${escapeHtml(product.unit)}</p>
        <p class="subtle" data-stock-label="${product.id}">${escapeHtml(stockText)}</p>
        <div class="product-actions">
          <label>Quantidade
            <input data-product-quantity="${product.id}" type="number" min="${minimum}" max="${product.unit === "kg" ? "100" : "100"}" step="${step}" value="${defaultQuantity}" aria-label="Quantidade de ${escapeHtml(product.name)}" ${disabled ? "disabled" : ""}>
          </label>
          <button class="button button-primary" type="button" data-add-product="${product.id}" ${disabled ? "disabled" : ""}>Adicionar</button>
        </div>
      </article>`;
  }).join("");
}

function updateCatalogStock() {
  for (const product of products) {
    const stockLabel = elements.catalog.querySelector(`[data-stock-label="${product.id}"]`);
    const quantityInput = elements.catalog.querySelector(`[data-product-quantity="${product.id}"]`);
    const addButton = elements.catalog.querySelector(`[data-add-product="${product.id}"]`);
    if (!stockLabel || !quantityInput || !addButton) {
      renderCatalog();
      return;
    }
    stockLabel.textContent = product.unit === "kg"
      ? `${(product.stockMilli / 1000).toLocaleString("pt-BR")} kg disponíveis`
      : `${Math.floor(product.stockMilli / 1000)} ${product.unit} disponíveis`;
    const soldOut = !currentClient || product.stockMilli <= 0;
    quantityInput.disabled = soldOut;
    addButton.disabled = soldOut;
  }
}

function renderCart() {
  const entries = [...cart.entries()];
  if (!entries.length) {
    elements.cartItems.innerHTML = '<p class="subtle">Seu carrinho está vazio.</p>';
    elements.cartTotal.textContent = formatPrice(0);
    elements.checkout.disabled = true;
    return;
  }

  let total = 0;
  elements.cartItems.innerHTML = entries.map(([productId, quantityMilli]) => {
    const product = productById(productId);
    if (!product) return "";
    const lineTotal = Math.round(product.priceCents * quantityMilli / 1000);
    total += lineTotal;
    const inputValue = product.unit === "kg"
      ? (quantityMilli / 1000).toString()
      : (quantityMilli / 1000).toString();
    const step = product.unit === "kg" ? "0.25" : "1";
    const min = product.unit === "kg" ? "0.25" : "1";
    return `
      <div class="cart-row">
        <div class="cart-row-main"><strong>${escapeHtml(product.name)}</strong><span>${formatPrice(product.priceCents)} / ${escapeHtml(product.unit)} · ${formatPrice(lineTotal)}</span></div>
        <div class="cart-row-actions">
          <input type="number" min="${min}" max="100" step="${step}" value="${inputValue}" data-cart-quantity="${productId}" aria-label="Quantidade de ${escapeHtml(product.name)} no carrinho">
          <button class="remove-item" type="button" data-remove-product="${productId}" aria-label="Remover ${escapeHtml(product.name)}">×</button>
        </div>
      </div>`;
  }).join("");
  elements.cartTotal.textContent = formatPrice(total);
  elements.checkout.disabled = !currentClient;
}

function renderOrders() {
  if (!currentClient) {
    elements.orders.innerHTML = '<p class="subtle">Cadastre-se para acompanhar seus pedidos.</p>';
    return;
  }
  const customerOrders = orders.filter((order) => order.clientId === currentClient.id).reverse();
  elements.orders.innerHTML = customerOrders.length
    ? customerOrders.map((order) => `
        <article class="order-status">
          <span>Pedido #${escapeHtml(order.id)} · ${formatPrice(order.totalCents)}</span>
          <strong>${escapeHtml(statusLabels[order.status] || order.status)}</strong>
        </article>`).join("")
    : '<p class="subtle">Você ainda não fez pedidos.</p>';
}

async function refreshData() {
  const data = await requestApi("/api/bootstrap");
  const productsChanged = JSON.stringify(products) !== JSON.stringify(data.products);
  const ordersChanged = JSON.stringify(orders) !== JSON.stringify(data.orders);
  products = data.products;
  orders = data.orders;
  if (productsChanged) {
    if (elements.catalog.querySelector(".product-card")) updateCatalogStock();
    else renderCatalog();
  }
  if (ordersChanged) renderOrders();
}

elements.customerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  elements.customerFeedback.textContent = "";
  const formData = new FormData(elements.customerForm);
  const name = String(formData.get("name") || "").trim();
  const address = String(formData.get("address") || "").trim();
  try {
    currentClient = await requestApi("/api/clients", {
      method: "POST",
      body: JSON.stringify({ name, address })
    });
    elements.customerForm.hidden = true;
    elements.customerInfo.hidden = false;
    elements.customerInfo.textContent = `Cliente #${currentClient.id}: ${currentClient.name} · ${currentClient.address}`;
    elements.customerFeedback.textContent = "Cadastro salvo em clientes.dat. Agora você já pode adicionar produtos.";
    await refreshData();
    updateCatalogStock();
    renderCart();
    renderOrders();
  } catch (error) {
    elements.customerFeedback.textContent = `Não foi possível cadastrar: ${error.message}`;
  }
});

elements.catalog.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("button[data-add-product]");
  if (!(button instanceof HTMLButtonElement)) return;
  const product = productById(button.dataset.addProduct);
  const input = elements.catalog.querySelector(`[data-product-quantity="${product.id}"]`);
  const quantity = productInputQuantity(product, input.value);
  if (!quantity || quantity > product.stockMilli) {
    elements.checkoutFeedback.textContent = "Quantidade inválida ou maior que o estoque disponível.";
    return;
  }
  const updatedQuantity = (cart.get(product.id) || 0) + quantity;
  if (updatedQuantity > product.stockMilli) {
    elements.checkoutFeedback.textContent = `O carrinho excede o estoque de ${product.name}.`;
    return;
  }
  cart.set(product.id, updatedQuantity);
  elements.checkoutFeedback.textContent = `${product.name} adicionado ao carrinho.`;
  renderCart();
});

elements.cartItems.addEventListener("input", (event) => {
  if (!(event.target instanceof HTMLInputElement) || !event.target.matches("[data-cart-quantity]")) return;
  const product = productById(event.target.dataset.cartQuantity);
  const quantity = productInputQuantity(product, event.target.value);
  if (!quantity || quantity > product.stockMilli) return;
  cart.set(product.id, quantity);
  renderCart();
});

elements.cartItems.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("button[data-remove-product]");
  if (!button) return;
  cart.delete(Number(button.dataset.removeProduct));
  renderCart();
});

elements.checkout.addEventListener("click", async () => {
  if (!currentClient || cart.size === 0) return;
  elements.checkout.disabled = true;
  elements.checkoutFeedback.textContent = "";
  try {
    const order = await requestApi("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        clientId: currentClient.id,
        items: [...cart.entries()].map(([productId, quantityMilli]) => ({ productId, quantityMilli }))
      })
    });
    cart.clear();
    elements.checkoutFeedback.textContent = `Pedido #${order.id} recebido e enviado para a loja.`;
    await refreshData();
  } catch (error) {
    elements.checkoutFeedback.textContent = `Não foi possível fechar o pedido: ${error.message}`;
  } finally {
    renderCart();
  }
});

elements.simulationForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const count = Number(new FormData(elements.simulationForm).get("count"));
  const button = elements.simulationForm.querySelector("button");
  button.disabled = true;
  elements.simulationFeedback.textContent = "Simulando cadastros, carrinhos e pedidos...";
  try {
    const result = await requestApi("/api/simulations", {
      method: "POST",
      body: JSON.stringify({ count })
    });
    elements.simulationFeedback.textContent = `${result.clientsCreated} clientes cadastrados e ${result.ordersCreated} pedidos enviados à loja.`;
    await refreshData();
  } catch (error) {
    elements.simulationFeedback.textContent = `A simulação não foi concluída: ${error.message}`;
  } finally {
    button.disabled = false;
  }
});

refreshData().catch((error) => {
  elements.catalog.innerHTML = `<p class="feedback">Não foi possível carregar o catálogo: ${escapeHtml(error.message)}. Inicie o servidor local com <code>python3 servidor-teste-python/server.py</code>.</p>`;
});
window.setInterval(() => {
  refreshData().catch((error) => {
    elements.checkoutFeedback.textContent = `Falha ao atualizar estoque e pedidos: ${error.message}`;
  });
}, 4000);
