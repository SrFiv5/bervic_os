
"use strict";

/* ==========================================
   BERVIC - SISTEMA DE ORDENS DE SERVIÇO
   ========================================== */

const STORAGE_KEY = "bervic_ordens_v2";

let orders = [];
let currentOS = null;
let directoryHandle = null;
let itemCounter = 0;

/* ---------- ELEMENTOS E UTILITÁRIOS ---------- */

const $ = id => document.getElementById(id);

const money = value => Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
});

const today = () => {
    const date = new Date();
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");
};

const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
}[char]));

const normalize = value => String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const plateFormat = value => String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 7);

function generateId() {
    return "OS-" + Date.now().toString(36).toUpperCase()
        + Math.random().toString(36).slice(2, 6).toUpperCase();
}

function generateNumber() {
    const numbers = orders
        .map(os => Number(os.number))
        .filter(Number.isFinite);

    return String(Math.max(0, ...numbers) + 1).padStart(4, "0");
}

function toast(message) {
    const element = $("toast");
    element.textContent = message;
    element.classList.add("show");

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
        element.classList.remove("show");
    }, 3000);
}

/* ---------- INICIALIZAÇÃO ---------- */

function init() {
    loadOrders();

    $("osDate").value = today();
    $("currentYear").textContent = new Date().getFullYear();

    $("vehiclePlate").addEventListener("input", event => {
        const position = event.target.selectionStart;
        event.target.value = plateFormat(event.target.value);
        event.target.setSelectionRange(position, position);
    });

    $("osForm").addEventListener("submit", saveOS);

    addItem();
    renderHistory();
    updateStats();

    $("storageStatus").textContent = "Armazenamento local ativo";

    window.addEventListener("keydown", event => {
        if (event.key === "Escape") closeModal();
    });

    $("detailModal").addEventListener("click", event => {
        if (event.target === $("detailModal")) closeModal();
    });
}

function loadOrders() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        orders = stored ? JSON.parse(stored) : [];

        if (!Array.isArray(orders)) orders = [];
    } catch (error) {
        console.error("Erro ao carregar OS:", error);
        orders = [];
        toast("Não foi possível ler os registros locais.");
    }
}

function persistOrders() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
        return true;
    } catch (error) {
        console.error(error);
        toast("Armazenamento local cheio ou indisponível. Faça um backup.");
        return false;
    }
}

/* ---------- NAVEGAÇÃO ---------- */

function showPage(pageId, button) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.remove("active");
    });

    $(pageId).classList.add("active");

    document.querySelectorAll(".nav-btn").forEach(btn => {
        btn.classList.remove("active");
    });

    if (button) {
        button.classList.add("active");
    } else {
        const nav = document.querySelector(`[data-page="${pageId}"]`);
        if (nav) nav.classList.add("active");
    }

    if (pageId === "historyPage") {
        renderHistory();
        updateStats();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- ITENS DA OS ---------- */

function addItem(data = {}) {
    itemCounter++;

    const id = "item-" + itemCounter;
    const container = $("itemsContainer");

    const row = document.createElement("div");
    row.className = "item-row";
    row.dataset.itemId = id;

    row.innerHTML = `
        <input class="item-description item-description"
            placeholder="Descrição do serviço ou peça"
            maxlength="180"
            value="${safe(data.description || "")}">

        <select class="item-type">
            <option value="labor" ${data.type === "labor" || !data.type ? "selected" : ""}>
                Mão de obra
            </option>
            <option value="part" ${data.type === "part" ? "selected" : ""}>
                Peça
            </option>
        </select>

        <input class="item-quantity" type="number"
            min="0.01" step="0.01" placeholder="1"
            value="${data.quantity ?? 1}">

        <input class="item-price" type="number"
            min="0" step="0.01" placeholder="0,00"
            value="${data.price ?? ""}">

        <span class="item-total">${money(0)}</span>

        <button type="button" class="remove-item" title="Remover item">×</button>
    `;

    container.appendChild(row);

    row.querySelectorAll("input, select").forEach(element => {
        element.addEventListener("input", calculateTotals);
        element.addEventListener("change", calculateTotals);
    });

    row.querySelector(".remove-item").addEventListener("click", () => {
        row.remove();

        if (!$("itemsContainer").children.length) {
            addItem();
        }

        calculateTotals();
    });

    calculateTotals();
}

function getItems() {
    return [...$("itemsContainer").querySelectorAll(".item-row")]
        .map(row => {
            const description = row.querySelector(".item-description").value.trim();
            const type = row.querySelector(".item-type").value;
            const quantity = Number(row.querySelector(".item-quantity").value);
            const price = Number(row.querySelector(".item-price").value);

            return {
                description,
                type,
                quantity,
                price,
                total: quantity * price
            };
        })
        .filter(item => item.description);
}

function calculateTotals() {
    let labor = 0;
    let parts = 0;

    document.querySelectorAll(".item-row").forEach(row => {
        const quantity = Number(row.querySelector(".item-quantity").value) || 0;
        const price = Number(row.querySelector(".item-price").value) || 0;
        const type = row.querySelector(".item-type").value;

        const total = quantity * price;

        row.querySelector(".item-total").textContent = money(total);

        if (type === "labor") labor += total;
        if (type === "part") parts += total;
    });

    $("laborTotal").textContent = money(labor);
    $("partsTotal").textContent = money(parts);
    $("grandTotal").textContent = money(labor + parts);

    return { labor, parts, total: labor + parts };
}

/* ---------- CADASTRO E EDIÇÃO ---------- */

function collectForm() {
    const plate = plateFormat($("vehiclePlate").value);

    if (plate.length !== 7) {
        throw new Error("Informe uma placa válida com 7 caracteres.");
    }

    const items = getItems();

    if (!items.length) {
        throw new Error("Adicione pelo menos um serviço ou uma peça.");
    }

    for (const item of items) {
        if (!item.description) {
            throw new Error("Preencha a descrição de todos os itens.");
        }

        if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
            throw new Error("A quantidade dos itens deve ser maior que zero.");
        }

        if (!Number.isFinite(item.price) || item.price < 0) {
            throw new Error("Informe um preço válido para todos os itens.");
        }
    }

    const totals = calculateTotals();

    return {
        client: {
            name: $("clientName").value.trim(),
            phone: $("clientPhone").value.trim()
        },
        vehicle: {
            brand: $("vehicleBrand").value.trim(),
            model: $("vehicleModel").value.trim(),
            year: $("vehicleYear").value.trim(),
            plate
        },
        date: $("osDate").value,
        observations: $("observations").value.trim(),
        items,
        totals
    };
}

function saveOS(event) {
    event.preventDefault();

    try {
        const data = collectForm();

        if (!data.client.name) {
            throw new Error("Informe o nome do cliente.");
        }

        if (!data.vehicle.model) {
            throw new Error("Informe o modelo do veículo.");
        }

        const editingId = $("editingId").value;

        if (editingId) {
            const index = orders.findIndex(os => os.id === editingId);

            if (index === -1) {
                throw new Error("A OS que você está editando não foi encontrada.");
            }

            orders[index] = {
                ...orders[index],
                ...data,
                updatedAt: new Date().toISOString()
            };

            if (!persistOrders()) return;

            saveTXTFile(orders[index]);
            toast("Ordem de Serviço atualizada!");
        } else {
            const os = {
                id: generateId(),
                number: generateNumber(),
                createdAt: new Date().toISOString(),
                ...data
            };

            orders.unshift(os);

            if (!persistOrders()) {
                orders.shift();
                return;
            }

            saveTXTFile(os);
            toast("Ordem de Serviço cadastrada!");
        }

        resetForm();
        renderHistory();
        updateStats();
        showPage("historyPage");

    } catch (error) {
        alert(error.message || "Erro ao salvar a OS.");
    }
}

function resetForm() {
    $("osForm").reset();
    $("editingId").value = "";
    $("osDate").value = today();
    $("itemsContainer").innerHTML = "";
    $("formTitle").textContent = "Nova Ordem de Serviço";
    $("saveButton").textContent = "✓ Salvar Ordem de Serviço";

    addItem();
    calculateTotals();
}

function editOS(id) {
    const os = orders.find(item => item.id === id);

    if (!os) {
        toast("OS não encontrada.");
        return;
    }

    $("editingId").value = os.id;
    $("clientName").value = os.client.name;
    $("clientPhone").value = os.client.phone || "";
    $("osDate").value = os.date || today();

    $("vehicleBrand").value = os.vehicle.brand || "";
    $("vehicleModel").value = os.vehicle.model || "";
    $("vehicleYear").value = os.vehicle.year || "";
    $("vehiclePlate").value = os.vehicle.plate || "";

    $("observations").value = os.observations || "";

    $("itemsContainer").innerHTML = "";

    os.items.forEach(item => addItem(item));

    if (!os.items.length) addItem();

    $("formTitle").textContent = "Editar OS #" + os.number;
    $("saveButton").textContent = "✓ Atualizar Ordem de Serviço";

    closeModal();
    showPage("newPage");
}

/* ---------- HISTÓRICO E PESQUISA ---------- */

function renderHistory() {
    const search = normalize($("searchInput").value);
    const table = $("historyTable");

    const filtered = orders.filter(os => {
        const searchable = [
            os.number,
            os.id,
            os.client.name,
            os.client.phone,
            os.vehicle.brand,
            os.vehicle.model,
            os.vehicle.plate,
            os.vehicle.year,
            os.date
        ].join(" ");

        return normalize(searchable).includes(search);
    });

    table.innerHTML = "";

    $("emptyHistory").style.display = filtered.length ? "none" : "block";

    filtered.forEach(os => {
        const tr = document.createElement("tr");

        tr.innerHTML = `
            <td><strong>#${safe(os.number)}</strong></td>
            <td>${safe(os.client.name)}</td>
            <td>${safe((os.vehicle.brand || "") + " " + os.vehicle.model)}</td>
            <td><span class="plate">${safe(os.vehicle.plate)}</span></td>
            <td>${formatDate(os.date)}</td>
            <td><strong>${money(os.totals.total)}</strong></td>
            <td>
                <div class="action-group">
                    <button class="action-btn" title="Ver detalhes"
                        onclick="viewOS('${os.id}')">◉</button>
                    <button class="action-btn" title="Editar"
                        onclick="editOS('${os.id}')">✎</button>
                    <button class="action-btn" title="Baixar TXT"
                        onclick="downloadTXT('${os.id}')">↓</button>
                    <button class="action-btn delete" title="Excluir"
                        onclick="deleteOS('${os.id}')">×</button>
                </div>
            </td>
        `;

        table.appendChild(tr);
    });
}

function clearSearch() {
    $("searchInput").value = "";
    renderHistory();
}

function updateStats() {
    $("statCount").textContent = orders.length;

    const total = orders.reduce((sum, os) => {
        return sum + Number(os.totals?.total || 0);
    }, 0);

    $("statValue").textContent = money(total);
}

function deleteOS(id) {
    const os = orders.find(item => item.id === id);

    if (!os) return;

    if (!confirm(`Deseja realmente excluir a OS #${os.number} de ${os.client.name}?`)) {
        return;
    }

    orders = orders.filter(item => item.id !== id);

    if (!persistOrders()) {
        loadOrders();
        return;
    }

    renderHistory();
    updateStats();
    closeModal();
    toast("OS excluída do histórico local.");
}

/* ---------- FORMATAÇÃO ---------- */

function formatDate(dateString) {
    if (!dateString) return "-";

    const parts = dateString.split("-");
    if (parts.length !== 3) return dateString;

    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/* ---------- DETALHES ---------- */

function viewOS(id) {
    const os = orders.find(item => item.id === id);

    if (!os) return;

    currentOS = os;

    const itemsHTML = os.items.map(item => `
        <tr>
            <td>${safe(item.description)}</td>
            <td>${item.type === "labor" ? "Mão de obra" : "Peça"}</td>
            <td>${item.quantity}</td>
            <td>${money(item.price)}</td>
            <td>${money(item.total)}</td>
        </tr>
    `).join("");

    $("detailContent").innerHTML = `
        <div class="detail-block">
            <h3>Cliente</h3>
            <div class="detail-grid">
                <div class="detail-field">
                    <span>Nome</span>
                    <strong>${safe(os.client.name)}</strong>
                </div>
                <div class="detail-field">
                    <span>Telefone</span>
                    <strong>${safe(os.client.phone || "-")}</strong>
                </div>
            </div>
        </div>

        <div class="detail-block">
            <h3>Veículo</h3>
            <div class="detail-grid">
                <div class="detail-field">
                    <span>Marca e modelo</span>
                    <strong>${safe((os.vehicle.brand || "") + " " + os.vehicle.model)}</strong>
                </div>
                <div class="detail-field">
                    <span>Placa</span>
                    <strong>${safe(os.vehicle.plate)}</strong>
                </div>
                <div class="detail-field">
                    <span>Ano</span>
                    <strong>${safe(os.vehicle.year || "-")}</strong>
                </div>
                <div class="detail-field">
                    <span>Data</span>
                    <strong>${formatDate(os.date)}</strong>
                </div>
            </div>
        </div>

        <div class="detail-block">
            <h3>Serviços e peças</h3>
            <table class="detail-items">
                <thead>
                    <tr>
                        <th>Descrição</th>
                        <th>Tipo</th>
                        <th>Qtd.</th>
                        <th>Unit.</th>
                        <th>Total</th>
                    </tr>
                </thead>
                <tbody>${itemsHTML}</tbody>
            </table>
            <div class="detail-total">Total: ${money(os.totals.total)}</div>
            <p> Mão de obra: ${money(os.totals.labor)} </p>
            <p> Peças: ${money(os.totals.parts)} </p>
        </div>

        <div class="detail-block">
            <h3>Observações</h3>
            <p>${safe(os.observations || "Nenhuma observação.")}</p>
        </div>

        <div class="detail-field">
            <span>Identificador interno</span>
            <strong>${safe(os.id)}</strong>
        </div>
    `;

    $("detailModal").classList.add("open");
    $("detailModal").setAttribute("aria-hidden", "false");
}

function closeModal() {
    $("detailModal").classList.remove("open");
    $("detailModal").setAttribute("aria-hidden", "true");
}

function downloadCurrentTXT() {
    if (currentOS) downloadTXT(currentOS.id);
}

/* ---------- GERAR CONTEÚDO TXT ---------- */

function makeTXT(os) {
    const lines = [
        "==================================================",
        "                    BERVIC",
        "              ORDEM DE SERVIÇO",
        "==================================================",
        "",
        `ORDEM DE SERVIÇO: ${os.number}`,
        `IDENTIFICADOR: ${os.id}`,
        `DATA: ${formatDate(os.date)}`,
        "",
        "---------------- CLIENTE ----------------",
        `NOME: ${os.client.name}`,
        `TELEFONE: ${os.client.phone || "Não informado"}`,
        "",
        "---------------- VEÍCULO ----------------",
        `MARCA: ${os.vehicle.brand || "Não informado"}`,
        `MODELO: ${os.vehicle.model}`,
        `ANO: ${os.vehicle.year || "Não informado"}`,
        `PLACA: ${os.vehicle.plate}`,
        "",
        "------------ SERVIÇOS E PEÇAS ------------"
    ];

    os.items.forEach((item, index) => {
        lines.push(
            "",
            `ITEM ${index + 1}`,
            `DESCRIÇÃO: ${item.description}`,
            `TIPO: ${item.type === "labor" ? "Mão de obra" : "Peça"}`,
            `QUANTIDADE: ${item.quantity}`,
            `VALOR UNITÁRIO: ${money(item.price)}`,
            `TOTAL: ${money(item.total)}`
        );
    });

    lines.push(
        "",
        "---------------- VALORES ----------------",
        `MÃO DE OBRA: ${money(os.totals.labor)}`,
        `PEÇAS: ${money(os.totals.parts)}`,
        `VALOR TOTAL: ${money(os.totals.total)}`,
        "",
        "---------------- OBSERVAÇÕES ----------------",
        os.observations || "Nenhuma observação.",
        "",
        "==================================================",
        "             BERVIC - ORDEM DE SERVIÇO",
        "=================================================="
    );

    return lines.join("\r\n");
}

function downloadBlob(content, filename, mime) {
    const blob = new Blob(["\uFEFF", content], { type: mime });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function fileName(os) {
    const plate = plateFormat(os.vehicle.plate);
    return `OS_${os.number}_${plate}.txt`;
}

function downloadTXT(id) {
    const os = orders.find(item => item.id === id);
    if (!os) return;

    downloadBlob(makeTXT(os), fileName(os), "text/plain;charset=utf-8");
    toast("Download TXT iniciado.");
}

/* ---------- PASTA DE ARQUIVOS TXT ---------- */

async function chooseFolder() {
    if (!window.showDirectoryPicker) {
        alert(
            "Seu navegador não oferece suporte à seleção direta de pastas. " +
            "Use o Google Chrome ou Microsoft Edge atualizado em uma conexão segura."
        );
        return;
    }

    try {
        directoryHandle = await window.showDirectoryPicker({
            id: "bervic-os",
            mode: "readwrite"
        });

        const permission = await directoryHandle.requestPermission({
            mode: "readwrite"
        });

        if (permission !== "granted") {
            directoryHandle = null;
            toast("Permissão para gravar arquivos não concedida.");
            return;
        }

        $("storageStatus").textContent = "Pasta TXT conectada";
        toast("Pasta selecionada com sucesso!");

        // Grava uma cópia de todas as OS na pasta selecionada.
        for (const os of orders) {
            await writeTXTToFolder(os);
        }

    } catch (error) {
        if (error.name !== "AbortError") {
            console.error(error);
            toast("Não foi possível selecionar a pasta.");
        }
    }
}

async function writeTXTToFolder(os) {
    if (!directoryHandle) return false;

    try {
        const handle = await directoryHandle.getFileHandle(fileName(os), {
            create: true
        });

        const writable = await handle.createWritable();
        await writable.write("\uFEFF" + makeTXT(os));
        await writable.close();

        return true;
    } catch (error) {
        console.error("Erro ao gravar TXT:", error);
        return false;
    }
}

function saveTXTFile(os) {
    if (directoryHandle) {
        writeTXTToFolder(os).then(success => {
            if (!success) {
                toast("TXT não gravado na pasta. Use o download manual.");
            }
        });
    }
}

/* ---------- IMPRESSÃO E PDF ---------- */

function createPrintHTML(os) {
    const items = os.items.map(item => `
        <tr>
            <td>${safe(item.description)}</td>
            <td>${item.type === "labor" ? "Mão de obra" : "Peça"}</td>
            <td>${item.quantity}</td>
            <td>${money(item.price)}</td>
            <td>${money(item.total)}</td>
        </tr>
    `).join("");

    return `
        <div id="printArea">
            <div class="print-header">
                <h1>BERVIC</h1>
                <p>SISTEMA DE ORDENS DE SERVIÇO</p>
                <h2>ORDEM DE SERVIÇO Nº ${safe(os.number)}</h2>
            </div>

            <div class="print-section">
                <h3>IDENTIFICAÇÃO DO CLIENTE</h3>
                <div class="print-grid">
                    <p><b>Cliente:</b> ${safe(os.client.name)}</p>
                    <p><b>Telefone:</b> ${safe(os.client.phone || "-")}</p>
                    <p><b>Data:</b> ${formatDate(os.date)}</p>
                </div>
            </div>

            <div class="print-section">
                <h3>IDENTIFICAÇÃO DO VEÍCULO</h3>
                <div class="print-grid">
                    <p><b>Marca:</b> ${safe(os.vehicle.brand || "-")}</p>
                    <p><b>Modelo:</b> ${safe(os.vehicle.model)}</p>
                    <p><b>Ano:</b> ${safe(os.vehicle.year || "-")}</p>
                    <p><b>PLACA:</b> ${safe(os.vehicle.plate)}</p>
                </div>
            </div>

            <div class="print-section">
                <h3>SERVIÇOS E PEÇAS</h3>
                <table class="print-table">
                    <thead>
                        <tr>
                            <th>Descrição</th>
                            <th>Tipo</th>
                            <th>Qtd.</th>
                            <th>Valor unit.</th>
                            <th>Total</th>
                        </tr>
                    </thead>
                    <tbody>${items}</tbody>
                </table>
            </div>

            <div class="print-section">
                <h3>RESUMO FINANCEIRO</h3>
                <div class="print-grid">
                    <p><b>Mão de obra:</b> ${money(os.totals.labor)}</p>
                    <p><b>Peças:</b> ${money(os.totals.parts)}</p>
                </div>
                <div class="print-total">TOTAL: ${money(os.totals.total)}</div>
            </div>

            <div class="print-section">
                <h3>OBSERVAÇÕES</h3>
                <p>${safe(os.observations || "Nenhuma observação.")}</p>
            </div>

            <div class="print-signatures">
                <div>Assinatura do responsável</div>
                <div>Assinatura do cliente</div>
            </div>
        </div>
    `;
}

function printCurrentOS() {
    if (!currentOS) return;

    let printArea = document.getElementById("printArea");

    if (printArea) printArea.remove();

    document.body.insertAdjacentHTML("beforeend", createPrintHTML(currentOS));

    window.print();
}

function printOS(id) {
    const os = orders.find(item => item.id === id);
    if (!os) return;

    currentOS = os;
    printCurrentOS();
}

/* ---------- COMPARTILHAMENTO WHATSAPP ---------- */

function shareCurrentOS() {
    if (!currentOS) return;

    const os = currentOS;

    const text = [
        `*BERVIC - ORDEM DE SERVIÇO #${os.number}*`,
        "",
        `*Cliente:* ${os.client.name}`,
        `*Telefone:* ${os.client.phone || "Não informado"}`,
        "",
        "*VEÍCULO*",
        `Marca: ${os.vehicle.brand || "-"}`,
        `Modelo: ${os.vehicle.model}`,
        `Ano: ${os.vehicle.year || "-"}`,
        `*PLACA: ${os.vehicle.plate}*`,
        "",
        `*Data:* ${formatDate(os.date)}`,
        "",
        "*SERVIÇOS E PEÇAS*",
        ...os.items.map((item, index) =>
            `${index + 1}. ${item.description} (${item.type === "labor" ? "M.O." : "Peça"}) - ${item.quantity} x ${money(item.price)} = ${money(item.total)}`
        ),
        "",
        `Mão de obra: ${money(os.totals.labor)}`,
        `Peças: ${money(os.totals.parts)}`,
        `*TOTAL: ${money(os.totals.total)}*`,
        "",
        `Observações: ${os.observations || "Nenhuma"}`
    ].join("\n");

    const url = "https://wa.me/?text=" + encodeURIComponent(text);
    window.open(url, "_blank", "noopener,noreferrer");
}

/* ---------- BACKUP JSON ---------- */

function exportBackup() {
    const backup = {
        application: "BERVIC",
        version: 2,
        exportedAt: new Date().toISOString(),
        total: orders.length,
        orders
    };

    const date = today();

    downloadBlob(
        JSON.stringify(backup, null, 2),
        `BERVIC_BACKUP_${date}.json`,
        "application/json;charset=utf-8"
    );

    toast("Backup JSON gerado.");
}

function importBackup(event) {
    const file = event.target.files[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
        try {
            const data = JSON.parse(reader.result);

            const imported = Array.isArray(data) ? data : data.orders;

            if (!Array.isArray(imported)) {
                throw new Error("O arquivo não contém uma lista válida de OS.");
            }

            if (!confirm(
                `Foram encontrados ${imported.length} registros. ` +
                "Deseja mesclar com as OS atuais? Registros com o mesmo ID serão substituídos."
            )) {
                return;
            }

            const map = new Map(orders.map(os => [os.id, os]));

            imported.forEach(os => {
                if (!os || !os.id || !os.client || !os.vehicle || !os.totals) {
                    return;
                }

                if (!Array.isArray(os.items)) return;

                if (!os.vehicle.plate || plateFormat(os.vehicle.plate).length !== 7) {
                    return;
                }

                map.set(os.id, {
                    ...os,
                    vehicle: {
                        ...os.vehicle,
                        plate: plateFormat(os.vehicle.plate)
                    }
                });
            });

            const previous = orders;
            orders = [...map.values()];

            if (!persistOrders()) {
                orders = previous;
                return;
            }

            renderHistory();
            updateStats();

            toast("Backup restaurado com sucesso!");

            if (directoryHandle) {
                orders.forEach(os => saveTXTFile(os));
            }

        } catch (error) {
            alert("Erro ao importar backup: " + error.message);
        } finally {
            event.target.value = "";
        }
    };

    reader.onerror = () => alert("Não foi possível ler o arquivo.");
    reader.readAsText(file);
}

/* ---------- INÍCIO ---------- */

document.addEventListener("DOMContentLoaded", init);
