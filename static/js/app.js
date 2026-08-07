// Routine - Gestão de Rotina Suprema
// JavaScript Frontend Controller

// Current Global State
let currentSelectedDate = new Date().toISOString().split('T')[0];
let activeEventFilter = 'all'; // all, today, meetings, tasks

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    initClock();
    initDatePicker();
    loadDashboard();
    checkAppUpdates(); // Run background update checking
    initDropdownOutsideClicks(); // Listen for outside clicks to close custom dropdowns
    
    // Lucide Icons Render
    lucide.createIcons();
});

// ==========================================
// 1. SYSTEM CLOCK & GENERAL UI HELPERS
// ==========================================

function initClock() {
    const clockEl = document.getElementById('digital-clock');
    const dateDisplayEl = document.getElementById('full-date-display');
    const greetingEl = document.getElementById('greeting-message');

    function update() {
        const now = new Date();
        
        // Digital clock time
        const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        if (clockEl) clockEl.innerText = timeStr;
        
        // Human-readable date
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        const fullDateStr = now.toLocaleDateString('pt-BR', options);
        // Capitalize first letter
        const capitalizedDate = fullDateStr.charAt(0).toUpperCase() + fullDateStr.slice(1);
        if (dateDisplayEl) dateDisplayEl.innerText = capitalizedDate;
        
        // Smart Greeting based on time
        const hour = now.getHours();
        let greeting = "Boa noite!";
        if (hour >= 5 && hour < 12) {
            greeting = "Bom dia!";
        } else if (hour >= 12 && hour < 18) {
            greeting = "Boa tarde!";
        }
        if (greetingEl) {
            greetingEl.innerHTML = `${greeting} <span class="bg-gradient-to-r from-purple-400 to-violet-400 bg-clip-text text-transparent">Foque nos seus objetivos hoje.</span>`;
        }
    }
    
    update();
    setInterval(update, 1000);
}

function initDatePicker() {
    const datePicker = document.getElementById('global-date-picker');
    const prevBtn = document.getElementById('prev-day-btn');
    const nextBtn = document.getElementById('next-day-btn');
    
    // Set date-picker default value to today in user's timezone
    const todayStr = new Date().toISOString().split('T')[0];
    datePicker.value = todayStr;
    currentSelectedDate = todayStr;
    
    // Handle date change
    datePicker.addEventListener('change', (e) => {
        currentSelectedDate = e.target.value;
        loadDashboard();
    });
    
    // Previous day button
    prevBtn.addEventListener('click', () => {
        let date = new Date(currentSelectedDate + 'T12:00:00'); // Prevent timezone issues
        date.setDate(date.getDate() - 1);
        const newDateStr = date.toISOString().split('T')[0];
        datePicker.value = newDateStr;
        currentSelectedDate = newDateStr;
        loadDashboard();
    });
    
    // Next day button
    nextBtn.addEventListener('click', () => {
        let date = new Date(currentSelectedDate + 'T12:00:00');
        date.setDate(date.getDate() + 1);
        const newDateStr = date.toISOString().split('T')[0];
        datePicker.value = newDateStr;
        currentSelectedDate = newDateStr;
        loadDashboard();
    });
}

// Global Load Dashboard function
function loadDashboard() {
    // 1. Load routines for selected date
    loadRoutines();
    // 2. Load events
    loadEvents();
    // 3. Load general statistics
    loadStats();
    
    // Update label on routine panel
    const routineDateLabel = document.getElementById('routine-date-label');
    const todayStr = new Date().toISOString().split('T')[0];
    if (currentSelectedDate === todayStr) {
        routineDateLabel.innerText = "Hoje";
    } else {
        const formatted = new Date(currentSelectedDate + 'T12:00:00')
            .toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
        routineDateLabel.innerText = formatted.toUpperCase();
    }
}

// ==========================================
// 2. DAILY ROUTINES BUSINESS LOGIC
// ==========================================

async function loadRoutines() {
    const container = document.getElementById('routines-list-container');
    try {
        const response = await fetch(`/api/routines?date=${currentSelectedDate}`);
        const routines = await response.json();
        
        if (routines.length === 0) {
            container.innerHTML = `
                <div class="p-8 text-center text-slate-500">
                    <i data-lucide="info" class="h-8 w-8 mx-auto mb-2 text-purple-400"></i>
                    <p class="text-sm font-medium">Nenhum hábito cadastrado na rotina diária.</p>
                    <button onclick="openRoutineModal()" class="text-xs text-purple-400 underline mt-2 font-semibold hover:text-purple-300">Criar meu primeiro hábito</button>
                </div>
            `;
            lucide.createIcons();
            return;
        }
        
        let html = '';
        routines.forEach(item => {
            const isCompleted = item.completed === 1;
            const categoryBadge = getCategoryStyle(item.category);
            
            html += `
                <div class="flex items-center justify-between p-4 hover:bg-slate-900/40 transition-all duration-200 group">
                    <div class="flex items-center space-x-3 min-w-0">
                        <!-- Custom Checklist circle -->
                        <button onclick="toggleRoutineStatus('${item.id}')" class="focus:outline-none shrink-0 transition-all duration-300">
                            ${isCompleted 
                                ? `<span class="h-6 w-6 rounded-full bg-emerald-500/20 border-2 border-emerald-500 flex items-center justify-center text-emerald-400 shadow-neon-emerald transform scale-105">
                                     <i data-lucide="check" class="h-3.5 w-3.5 stroke-[3px]"></i>
                                   </span>` 
                                : `<span class="h-6 w-6 rounded-full border-2 border-slate-700 hover:border-purple-500 flex items-center justify-center text-transparent hover:text-purple-400/40">
                                     <i data-lucide="check" class="h-3 w-3 stroke-[2px]"></i>
                                   </span>`
                            }
                        </button>
                        
                        <!-- Details -->
                        <div class="min-w-0">
                            <h4 class="text-sm font-semibold tracking-tight transition-all truncate ${isCompleted ? 'text-slate-500 line-through' : 'text-slate-100'}">
                                ${item.title}
                            </h4>
                            <div class="flex items-center space-x-2 mt-0.5">
                                <span class="text-xs font-mono font-medium text-slate-400 flex items-center">
                                    <i data-lucide="clock" class="h-3 w-3 mr-1 text-slate-500"></i> ${item.time}
                                </span>
                                <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${categoryBadge.bg} ${categoryBadge.text}">
                                    ${item.category}
                                </span>
                            </div>
                        </div>
                    </div>
                    
                    <!-- Hover Actions -->
                    <div class="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-all">
                        <button onclick="openEditRoutineModal(${JSON.stringify(item).replace(/"/g, '&quot;')})" 
                                class="p-1.5 rounded-lg text-slate-400 hover:text-purple-400 hover:bg-slate-850/80 transition-all" title="Editar Hábito">
                            <i data-lucide="edit-3" class="h-3.5 w-3.5"></i>
                        </button>
                        <button onclick="deleteRoutine('${item.id}')" 
                                class="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-all" title="Excluir Hábito">
                            <i data-lucide="trash-2" class="h-3.5 w-3.5"></i>
                        </button>
                    </div>
                </div>
            `;
        });
        
        container.innerHTML = html;
        lucide.createIcons();
    } catch (err) {
        console.error("Erro ao carregar rotina:", err);
        showToast("Erro ao carregar hábitos da rotina", "error");
    }
}

async function toggleRoutineStatus(id) {
    try {
        const response = await fetch(`/api/routines/${id}/toggle`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ date: currentSelectedDate })
        });
        const result = await response.json();
        
        if (result.success) {
            loadRoutines();
            loadStats();
            showToast(result.message || "Hábito updated!", "success");
        }
    } catch (err) {
        console.error(err);
        showToast("Erro ao alterar status do hábito", "error");
    }
}

async function saveRoutine(e) {
    e.preventDefault();
    const id = document.getElementById('routine-id-input').value;
    const title = document.getElementById('routine-title-input').value;
    const time = document.getElementById('routine-time-input').value;
    const category = document.getElementById('routine-category-input').value;
    
    const payload = { title, time, category };
    const method = id ? 'PUT' : 'POST';
    const url = id ? `/api/routines/${id}` : '/api/routines';
    
    try {
        const response = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        
        if (result.success) {
            closeRoutineModal();
            loadRoutines();
            loadStats();
            showToast(id ? "Rotina atualizada!" : "Novo hábito adicionado à rotina!", "success");
        } else {
            showToast(result.error || "Ocorreu um erro", "error");
        }
    } catch (err) {
        console.error(err);
        showToast("Falha de conexão com o servidor", "error");
    }
}

async function deleteRoutine(id) {
    if (!confirm("Tem certeza que deseja excluir este hábito da sua rotina diária? Ele será permanentemente removido.")) {
        return;
    }
    try {
        const response = await fetch(`/api/routines/${id}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            loadRoutines();
            loadStats();
            showToast("Hábito deletado com sucesso", "success");
        }
    } catch (err) {
        console.error(err);
        showToast("Erro ao deletar hábito", "error");
    }
}

// ==========================================
// 3. EVENTS & MEETINGS BUSINESS LOGIC
// ==========================================

async function loadEvents() {
    const container = document.getElementById('events-list-container');
    const titleLabel = document.getElementById('events-list-title');
    
    try {
        let endpoint = '/api/events';
        if (activeEventFilter === 'today') {
            endpoint = `/api/events?date=${currentSelectedDate}`;
            titleLabel.innerText = "Compromissos de Hoje";
        } else if (activeEventFilter === 'meetings') {
            endpoint = `/api/events?category=Reunião`;
            titleLabel.innerText = "Reuniões Agendadas";
        } else if (activeEventFilter === 'tasks') {
            endpoint = `/api/events?category=Tarefa`;
            titleLabel.innerText = "Tarefas e Afazeres";
        } else {
            titleLabel.innerText = "Todos os Compromissos";
        }
        
        const response = await fetch(endpoint);
        const events = await response.json();
        
        if (events.length === 0) {
            container.innerHTML = `
                <div class="p-12 text-center text-slate-500">
                    <div class="h-12 w-12 rounded-full bg-slate-900 flex items-center justify-center mx-auto mb-3">
                        <i data-lucide="calendar-range" class="h-6 w-6 text-slate-400"></i>
                    </div>
                    <p class="text-sm font-medium">Nenhum compromisso agendado para este filtro.</p>
                    <button onclick="openEventModal()" class="text-xs text-purple-400 hover:text-purple-300 font-semibold underline mt-2">Agendar novo compromisso agora</button>
                </div>
            `;
            lucide.createIcons();
            return;
        }
        
        let html = '';
        events.forEach(item => {
            const isCompleted = item.completed === 1;
            const categoryBadge = getCategoryStyle(item.category);
            
            // Format human date
            const itemDate = new Date(item.date + 'T12:00:00');
            const dateStrFormatted = itemDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
            
            html += `
                <div class="p-4 rounded-2xl glass-panel glass-panel-hover flex items-start justify-between gap-4 transition-all duration-300 relative group overflow-hidden">
                    <!-- Left colorful indicator side-bar depending on type -->
                    <div class="absolute left-0 top-0 bottom-0 w-1.5 ${categoryBadge.barColor}"></div>
                    
                    <div class="flex items-start space-x-3 pl-2 min-w-0">
                        <!-- Toggle event checkbox -->
                        <button onclick="toggleEventStatus('${item.id}')" class="mt-1 shrink-0 focus:outline-none transition-all duration-200">
                            ${isCompleted 
                                ? `<span class="h-5 w-5 rounded-md bg-emerald-500/20 border-2 border-emerald-500 flex items-center justify-center text-emerald-400">
                                     <i data-lucide="check" class="h-3 w-3 stroke-[3px]"></i>
                                   </span>` 
                                : `<span class="h-5 w-5 rounded-md border-2 border-slate-700 hover:border-purple-500 flex items-center justify-center text-transparent hover:text-purple-400/40">
                                     <i data-lucide="check" class="h-3 w-3 stroke-[2px]"></i>
                                   </span>`
                            }
                        </button>
                        
                        <!-- Event Description and title -->
                        <div class="min-w-0">
                            <div class="flex items-center space-x-2 flex-wrap gap-y-1">
                                <h4 class="text-sm font-bold tracking-tight ${isCompleted ? 'text-slate-500 line-through' : 'text-slate-100'}">
                                    ${item.title}
                                </h4>
                                <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${categoryBadge.bg} ${categoryBadge.text}">
                                    ${item.category}
                                </span>
                            </div>
                            
                            ${item.description ? `<p class="text-xs text-slate-400 mt-1 max-w-md line-clamp-2 ${isCompleted ? 'line-through opacity-60' : ''}">${item.description}</p>` : ''}
                            
                            <!-- Date and Time -->
                            <div class="flex items-center space-x-3 mt-2 text-[11px] font-medium text-slate-400">
                                <span class="flex items-center text-purple-400">
                                    <i data-lucide="calendar" class="h-3 w-3 mr-1"></i> ${dateStrFormatted}
                                </span>
                                <span class="flex items-center font-mono text-slate-300">
                                    <i data-lucide="clock" class="h-3 w-3 mr-1 text-slate-500"></i> ${item.time}
                                </span>
                            </div>
                        </div>
                    </div>
                    
                    <!-- Edit/Delete Action tools -->
                    <div class="flex items-center space-x-1 shrink-0 opacity-0 group-hover:opacity-100 transition-all">
                        <button onclick="openEditEventModal(${JSON.stringify(item).replace(/"/g, '&quot;')})" 
                                class="p-1.5 rounded-lg text-slate-400 hover:text-purple-400 hover:bg-slate-850 transition-all" title="Editar Evento">
                            <i data-lucide="edit-3" class="h-3.5 w-3.5"></i>
                        </button>
                        <button onclick="deleteEvent('${item.id}')" 
                                class="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-all" title="Cancelar Evento">
                            <i data-lucide="trash-2" class="h-3.5 w-3.5"></i>
                        </button>
                    </div>
                </div>
            `;
        });
        
        container.innerHTML = html;
        lucide.createIcons();
    } catch (err) {
        console.error(err);
        showToast("Falha ao carregar lista de compromissos", "error");
    }
}

async function toggleEventStatus(id) {
    try {
        const response = await fetch(`/api/events/${id}/toggle`, { method: 'POST' });
        const result = await response.json();
        if (result.success) {
            loadEvents();
            loadStats();
            showToast(result.message || "Status do evento atualizado!", "success");
        }
    } catch (err) {
        console.error(err);
        showToast("Erro ao alterar status do compromisso", "error");
    }
}

async function saveEvent(e) {
    e.preventDefault();
    const id = document.getElementById('event-id-input').value;
    const title = document.getElementById('event-title-input').value;
    const description = document.getElementById('event-desc-input').value;
    const date = document.getElementById('event-date-input').value;
    const time = document.getElementById('event-time-input').value;
    const category = document.getElementById('event-category-input').value;
    
    const payload = { title, description, date, time, category };
    const method = id ? 'PUT' : 'POST';
    const url = id ? `/api/events/${id}` : '/api/events';
    
    try {
        const response = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        
        if (result.success) {
            closeEventModal();
            loadEvents();
            loadStats();
            showToast(id ? "Compromisso atualizado!" : "Compromisso agendado com sucesso!", "success");
        } else {
            showToast(result.error || "Erro ao salvar", "error");
        }
    } catch (err) {
        console.error(err);
        showToast("Erro ao conectar com o servidor", "error");
    }
}

async function deleteEvent(id) {
    if (!confirm("Confirmar o cancelamento definitivo deste compromisso da sua agenda?")) {
        return;
    }
    try {
        const response = await fetch(`/api/events/${id}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            loadEvents();
            loadStats();
            showToast("Compromisso cancelado e removido", "success");
        }
    } catch (err) {
        console.error(err);
        showToast("Erro ao cancelar compromisso", "error");
    }
}

function filterEvents(type) {
    activeEventFilter = type;
    
    // Toggle active state in buttons styles
    const buttons = {
        all: document.getElementById('filter-all-btn'),
        today: document.getElementById('filter-today-btn'),
        meetings: document.getElementById('filter-meetings-btn'),
        tasks: document.getElementById('filter-tasks-btn')
    };
    
    Object.keys(buttons).forEach(key => {
        const btn = buttons[key];
        if (key === type) {
            btn.className = "px-3 py-1.5 rounded-lg font-semibold bg-purple-600 text-white transition-all";
        } else {
            btn.className = "px-3 py-1.5 rounded-lg font-semibold text-slate-400 hover:text-white transition-all";
        }
    });
    
    loadEvents();
}

// ==========================================
// 4. METRICS / STATS SYSTEM
// ==========================================

async function loadStats() {
    try {
        const response = await fetch(`/api/stats?date=${currentSelectedDate}`);
        const stats = await response.json();
        
        // 1. Update Routine Progress Circle & Text
        const routineRatio = document.getElementById('kpi-routine-ratio');
        const routinePct = document.getElementById('kpi-routine-percentage');
        const routineBar = document.getElementById('kpi-routine-bar');
        
        if (stats.routines) {
            routineRatio.innerText = `${stats.routines.completed}/${stats.routines.total}`;
            routinePct.innerText = `(${stats.routines.percentage}%)`;
            routineBar.style.width = `${stats.routines.percentage}%`;
        }
        
        // 2. Update Today's Events Count
        const eventsToday = document.getElementById('kpi-events-today');
        const eventsSubtitle = document.getElementById('kpi-events-subtitle');
        
        if (stats.events_today) {
            eventsToday.innerText = stats.events_today.pending;
            if (stats.events_today.total === 0) {
                eventsSubtitle.innerText = "Livre para hoje!";
            } else {
                eventsSubtitle.innerText = `${stats.events_today.completed} de ${stats.events_today.total} concluídos hoje`;
            }
        }
        
        // 3. Update Next Focus Event
        const nextTitle = document.getElementById('kpi-next-event-title');
        const nextTime = document.getElementById('kpi-next-event-time');
        
        if (stats.next_event) {
            nextTitle.innerText = stats.next_event.title;
            // Format Next Event Date / Time
            const evDate = new Date(stats.next_event.date + 'T12:00:00');
            const todayStr = new Date().toISOString().split('T')[0];
            let dateLabel = evDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
            if (stats.next_event.date === todayStr) {
                dateLabel = "Hoje";
            }
            nextTime.innerText = `${dateLabel} às ${stats.next_event.time} • ${stats.next_event.category}`;
            nextTitle.className = "font-outfit text-sm font-bold text-white truncate mt-1";
        } else {
            nextTitle.innerText = "Nenhum compromisso";
            nextTime.innerText = "Tudo em dia!";
            nextTitle.className = "font-outfit text-sm font-semibold text-slate-500 truncate mt-1";
        }
    } catch (err) {
        console.error("Erro ao puxar métricas de stats:", err);
    }
}


// ==========================================
// 5. MODALS & FORMS HANDLERS
// ==========================================

function openRoutineModal() {
    // Clear inputs for fresh addition
    document.getElementById('routine-id-input').value = '';
    document.getElementById('routine-title-input').value = '';
    document.getElementById('routine-time-input').value = '08:00';
    
    // Set default category using custom dropdown helper
    selectDropdownOption('routine', 'Trabalho', 'Trabalho', 'indigo-500');
    
    document.getElementById('routine-modal-title').innerText = "Criar Novo Hábito de Rotina";
    
    const modal = document.getElementById('routine-modal');
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.children[0].classList.remove('scale-95');
        modal.children[0].classList.add('scale-100');
    }, 10);
}

function openEditRoutineModal(item) {
    document.getElementById('routine-id-input').value = item.id;
    document.getElementById('routine-title-input').value = item.title;
    document.getElementById('routine-time-input').value = item.time;
    
    // Pre-populate custom dropdown selection
    const routineColors = {
        'Trabalho': 'indigo-500',
        'Saúde': 'emerald-500',
        'Pessoal': 'slate-400',
        'Lazer': 'amber-500',
        'Estudo': 'cyan-500'
    };
    selectDropdownOption('routine', item.category, item.category, routineColors[item.category] || 'indigo-500');
    
    document.getElementById('routine-modal-title').innerText = "Editar Hábito de Rotina";
    
    const modal = document.getElementById('routine-modal');
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.children[0].classList.remove('scale-95');
        modal.children[0].classList.add('scale-100');
    }, 10);
}

function closeRoutineModal() {
    const modal = document.getElementById('routine-modal');
    modal.children[0].classList.add('scale-95');
    modal.children[0].classList.remove('scale-100');
    setTimeout(() => {
        modal.classList.add('hidden');
    }, 150);
}

function openEventModal() {
    // Clear inputs
    document.getElementById('event-id-input').value = '';
    document.getElementById('event-title-input').value = '';
    document.getElementById('event-desc-input').value = '';
    document.getElementById('event-date-input').value = currentSelectedDate;
    document.getElementById('event-time-input').value = '14:00';
    
    // Set default category
    selectDropdownOption('event', 'Reunião', 'Reunião 🤝', 'purple-500');
    
    document.getElementById('event-modal-title').innerText = "Agendar Novo Compromisso";
    
    const modal = document.getElementById('event-modal');
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.children[0].classList.remove('scale-95');
        modal.children[0].classList.add('scale-100');
    }, 10);
}

function openEditEventModal(item) {
    document.getElementById('event-id-input').value = item.id;
    document.getElementById('event-title-input').value = item.title;
    document.getElementById('event-desc-input').value = item.description || '';
    document.getElementById('event-date-input').value = item.date;
    document.getElementById('event-time-input').value = item.time;
    
    // Pre-populate custom dropdown selection
    const eventLabels = {
        'Reunião': 'Reunião 🤝',
        'Trabalho': 'Trabalho 💻',
        'Tarefa': 'Tarefa 📝',
        'Pessoal': 'Pessoal 👤',
        'Saúde': 'Saúde 🏥',
        'Importante': 'Urgente/Importante ⚠️'
    };
    const eventColors = {
        'Reunião': 'purple-500',
        'Trabalho': 'indigo-500',
        'Tarefa': 'teal-500',
        'Pessoal': 'slate-400',
        'Saúde': 'emerald-500',
        'Importante': 'rose-500'
    };
    selectDropdownOption('event', item.category, eventLabels[item.category] || item.category, eventColors[item.category] || 'indigo-500');
    
    document.getElementById('event-modal-title').innerText = "Editar Compromisso";
    
    const modal = document.getElementById('event-modal');
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.children[0].classList.remove('scale-95');
        modal.children[0].classList.add('scale-100');
    }, 10);
}

function closeEventModal() {
    const modal = document.getElementById('event-modal');
    modal.children[0].classList.add('scale-95');
    modal.children[0].classList.remove('scale-100');
    setTimeout(() => {
        modal.classList.add('hidden');
    }, 150);
}


// ==========================================
// 6. STYLES UTILITIES (BADGES & THEMES)
// ==========================================

function getCategoryStyle(cat) {
    switch (cat) {
        case 'Trabalho':
            return {
                bg: 'bg-indigo-500/10 border border-indigo-500/20',
                text: 'text-indigo-400',
                barColor: 'bg-indigo-500'
            };
        case 'Saúde':
            return {
                bg: 'bg-emerald-500/10 border border-emerald-500/20',
                text: 'text-emerald-400',
                barColor: 'bg-emerald-500'
            };
        case 'Pessoal':
            return {
                bg: 'bg-slate-500/10 border border-slate-500/20',
                text: 'text-slate-400',
                barColor: 'bg-slate-400'
            };
        case 'Lazer':
            return {
                bg: 'bg-amber-500/10 border border-amber-500/20',
                text: 'text-amber-400',
                barColor: 'bg-amber-500'
            };
        case 'Estudo':
            return {
                bg: 'bg-cyan-500/10 border border-cyan-500/20',
                text: 'text-cyan-400',
                barColor: 'bg-cyan-500'
            };
        case 'Reunião':
            return {
                bg: 'bg-purple-500/10 border border-purple-500/20',
                text: 'text-purple-400',
                barColor: 'bg-purple-500'
            };
        case 'Tarefa':
            return {
                bg: 'bg-teal-500/10 border border-teal-500/20',
                text: 'text-teal-400',
                barColor: 'bg-teal-500'
            };
        case 'Importante':
        case 'Urgente':
            return {
                bg: 'bg-rose-500/10 border border-rose-500/20',
                text: 'text-rose-400',
                barColor: 'bg-rose-500'
            };
        default:
            return {
                bg: 'bg-slate-500/10 border border-slate-500/20',
                text: 'text-slate-400',
                barColor: 'bg-slate-400'
            };
    }
}


// ==========================================
// 7. TOAST ALERT SYSTEM
// ==========================================

function showToast(message, type = "success") {
    const container = document.getElementById('toast-container');
    if (!container) return;
    
    const toast = document.createElement('div');
    toast.className = `flex items-center space-x-3 px-5 py-3.5 rounded-2xl border bg-slate-900/95 backdrop-blur-md shadow-2xl transition-all duration-350 transform translate-y-4 opacity-0 pointer-events-auto`;
    
    let icon = 'check-circle';
    let iconColor = 'text-emerald-400';
    let borderColor = 'border-slate-800';
    
    if (type === 'error') {
        icon = 'alert-triangle';
        iconColor = 'text-rose-500';
    } else if (type === 'warning') {
        icon = 'alert-circle';
        iconColor = 'text-amber-400';
    }
    
    toast.innerHTML = `
        <i data-lucide="${icon}" class="h-5 w-5 ${iconColor} shrink-0"></i>
        <p class="text-sm font-semibold text-slate-200">${message}</p>
    `;
    
    container.appendChild(toast);
    lucide.createIcons();
    
    // Animation in
    setTimeout(() => {
        toast.classList.remove('translate-y-4', 'opacity-0');
        toast.classList.add('translate-y-0', 'opacity-100');
    }, 50);
    
    // Animation out
    setTimeout(() => {
        toast.classList.add('translate-y-2', 'opacity-0');
        setTimeout(() => {
            toast.remove();
        }, 350);
    }, 3500);
}


// ==========================================
// 8. AUTO-UPDATE DESKTOP CLIENT DETECTOR
// ==========================================

async function checkAppUpdates() {
    try {
        const response = await fetch('/api/check_update');
        const updateInfo = await response.json();
        
        if (updateInfo.has_update) {
            console.log(`[Update Detector] Nova versão encontrada: ${updateInfo.latest_version}`);
            
            const container = document.getElementById('toast-container');
            if (!container) return;
            
            const updateToast = document.createElement('div');
            updateToast.className = `flex flex-col space-y-3 p-5 rounded-2xl border border-purple-500/30 bg-slate-900/95 backdrop-blur-md shadow-2xl pointer-events-auto max-w-sm transition-all duration-300 transform translate-y-4 opacity-0`;
            
            updateToast.innerHTML = `
                <div class="flex items-center space-x-3">
                    <div class="h-8 w-8 rounded-lg bg-purple-500/10 flex items-center justify-center text-purple-400 shrink-0">
                        <i data-lucide="sparkles" class="h-5 w-5"></i>
                    </div>
                    <div>
                        <h4 class="text-sm font-bold text-white">Nova versão disponível! (v${updateInfo.latest_version})</h4>
                        <p class="text-[11px] text-slate-400">Uma nova versão do Routine está disponível.</p>
                    </div>
                </div>
                
                <div class="bg-slate-950/60 rounded-lg p-2.5 border border-slate-800 text-[10px] text-slate-300 max-h-24 overflow-y-auto font-mono">
                    <strong>Notas de Versão:</strong><br/>
                    ${updateInfo.changelog}
                </div>
                
                <div class="flex items-center justify-end space-x-2 pt-1.5">
                    <button onclick="this.closest('.pointer-events-auto').remove()" class="text-[11px] text-slate-400 hover:text-white px-3 py-1.5 rounded-lg transition-all">
                        Depois
                    </button>
                    <a href="${updateInfo.download_url}" target="_blank" class="bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg transition-all shadow-md shadow-purple-600/10 flex items-center">
                        <i data-lucide="download" class="h-3.5 w-3.5 mr-1"></i> Baixar Atualização
                    </a>
                </div>
            `;
            
            container.appendChild(updateToast);
            lucide.createIcons();
            
            // Slide in
            setTimeout(() => {
                updateToast.classList.remove('translate-y-4', 'opacity-0');
                updateToast.classList.add('translate-y-0', 'opacity-100');
            }, 50);
        }
    } catch (err) {
        console.error("[Update Detector] Erro ao checar atualizações:", err);
    }
}


// ==========================================
// 9. PREMIUM CUSTOM DROPDOWN SELECT COMPONENT
// ==========================================

function toggleDropdown(id) {
    const dropdown = document.getElementById(id);
    if (!dropdown) return;
    
    // Toggle active dropdown visibility
    dropdown.classList.toggle('hidden');
    
    // Smooth transition trigger
    if (!dropdown.classList.contains('hidden')) {
        dropdown.classList.add('animate-in', 'fade-in', 'slide-in-from-top-2', 'duration-200');
    }
}

function selectDropdownOption(type, value, label, dotColorClass) {
    const input = document.getElementById(`${type}-category-input`);
    const btnText = document.getElementById(`${type}-category-btn-text`);
    const dropdown = document.getElementById(`${type}-category-dropdown`);
    
    if (!input || !btnText) return;
    
    // Set hidden input value
    input.value = value;
    
    // Render the beautiful customized button trigger displaying the selected colored bullet + label
    btnText.innerHTML = `
        <span class="w-2.5 h-2.5 rounded-full bg-${dotColorClass} mr-2.5 shrink-0 shadow-sm"></span>
        <span>${label}</span>
    `;
    
    // Hide the selection list
    if (dropdown) dropdown.classList.add('hidden');
}

function initDropdownOutsideClicks() {
    document.addEventListener('click', (e) => {
        // 1. Close Routine dropdown if clicking outside
        const routineBtn = document.getElementById('routine-category-btn');
        const routineDropdown = document.getElementById('routine-category-dropdown');
        if (routineBtn && routineDropdown && !routineBtn.contains(e.target) && !routineDropdown.contains(e.target)) {
            routineDropdown.classList.add('hidden');
        }
        
        // 2. Close Event dropdown if clicking outside
        const eventBtn = document.getElementById('event-category-btn');
        const eventDropdown = document.getElementById('event-category-dropdown');
        if (eventBtn && eventDropdown && !eventBtn.contains(e.target) && !eventDropdown.contains(e.target)) {
            eventDropdown.classList.add('hidden');
        }
    });
}
