const ACCESS_PIN = '050697';
const SESSION_AUTH_KEY = 'chas_na_movu_unlocked';
const SESSION_MONTH_KEY = 'chas_na_movu_selected_month';

const FIREBASE_DB_URL = 'https://oblk-61474-default-rtdb.firebaseio.com/chas_na_movu_students.json';
const LOCAL_BACKUP_KEY = 'chas_na_movu_students_v1';

const TEACHER_RATES = {
    'Маша': 400,
    'Надя': 250
};

const DAYS_ORDER = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const DAYS_FULL = {
    'Пн': 'Понеділок', 'Вт': 'Вівторок', 'Ср': 'Середа',
    'Чт': 'Четвер', 'Пт': "П'ятниця", 'Сб': 'Субота'
};

const MONTHS_UA = [
    'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
    'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'
];

const COURSE_PRICES = {
    'Англійська мова': 1600,
    'Польська мова': 1500,
    'Підготовка до школи': 1400
};

function getCurrentMonthKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getLocalDateISO(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatDateUkr(isoDate) {
    if (!isoDate || typeof isoDate !== 'string' || !isoDate.includes('-')) return '';
    const parts = isoDate.split('-');
    return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : isoDate;
}

function formatMonthUkr(monthKey) {
    if (!monthKey || !monthKey.includes('-')) return monthKey;
    const [year, monthStr] = monthKey.split('-');
    const monthIdx = parseInt(monthStr, 10) - 1;
    return `${MONTHS_UA[monthIdx] || monthStr} ${year}`;
}

function formatMoney(amount) {
    return amount.toLocaleString('uk-UA') + ' грн';
}

function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function sortStudentsAlphabetically(list) {
    return [...list].sort((a, b) =>
        (a.name || '').trim().localeCompare((b.name || '').trim(), 'uk', { sensitivity: 'base' })
    );
}

const INITIAL_MONTH_KEY = getCurrentMonthKey();
let selectedMonth = sessionStorage.getItem(SESSION_MONTH_KEY) || INITIAL_MONTH_KEY;
let students = [];
let isSaving = false;
let syncTimer = null;
let enteredPin = '';
let pageRenderCallback = null;

function renderShell(activePage) {
    const navItems = [
        { href: 'index.html', id: 'index', label: '📋 Список учнів' },
        { href: 'add.html', id: 'add', label: '➕ Додати учня' },
        { href: 'schedule.html', id: 'schedule', label: '🕒 Графік занять' },
        { href: 'finance.html', id: 'finance', label: '💰 Фінанси' },
        { href: 'export.html', id: 'export', label: '📁 Експорт / Копія' }
    ];

    const navHtml = navItems.map(item => `
        <a href="${item.href}" class="section-nav-btn ${activePage === item.id ? 'active' : ''}">
            ${item.label}
        </a>
    `).join('');

    const pinHtml = `
        <div class="pin-lock-screen" id="pinLockScreen">
            <div class="pin-card">
                <div class="pin-logo">🔐</div>
                <h2>ЧАС НА МОВУ</h2>
                <p>Введіть PIN-код для доступу до бази</p>
                <div class="pin-dots" id="pinDots">
                    <span class="pin-dot"></span><span class="pin-dot"></span><span class="pin-dot"></span>
                    <span class="pin-dot"></span><span class="pin-dot"></span><span class="pin-dot"></span>
                </div>
                <div class="pin-error-msg" id="pinErrorMsg"></div>
                <div class="pin-keypad">
                    <button type="button" class="pin-key" onclick="pressPinDigit('1')">1</button>
                    <button type="button" class="pin-key" onclick="pressPinDigit('2')">2</button>
                    <button type="button" class="pin-key" onclick="pressPinDigit('3')">3</button>
                    <button type="button" class="pin-key" onclick="pressPinDigit('4')">4</button>
                    <button type="button" class="pin-key" onclick="pressPinDigit('5')">5</button>
                    <button type="button" class="pin-key" onclick="pressPinDigit('6')">6</button>
                    <button type="button" class="pin-key" onclick="pressPinDigit('7')">7</button>
                    <button type="button" class="pin-key" onclick="pressPinDigit('8')">8</button>
                    <button type="button" class="pin-key" onclick="pressPinDigit('9')">9</button>
                    <button type="button" class="pin-key action-key" onclick="clearPin()">C</button>
                    <button type="button" class="pin-key" onclick="pressPinDigit('0')">0</button>
                    <button type="button" class="pin-key action-key" onclick="backspacePin()">⌫</button>
                </div>
            </div>
        </div>
    `;

    const headerHtml = `
        <header>
            <div class="brand-title-block">
                <h1>ЧАС НА МОВУ</h1>
                <div class="brand-subtitle">НАВЧАЛЬНИЙ ПРОСТІР</div>
            </div>
            <div class="month-switcher" title="Оберіть місяць для обліку оплат">
                <button type="button" class="month-nav-btn" onclick="changeMonth(-1)" title="Попередній місяць">◀</button>
                <input type="month" id="selectedMonthInput" class="month-input" onchange="onMonthInputChange()">
                <button type="button" class="month-nav-btn" onclick="changeMonth(1)" title="Наступний місяць">▶</button>
            </div>
        </header>
        <nav class="section-nav" aria-label="Навігація розділами">${navHtml}</nav>
    `;

    const footerHtml = `
        <footer class="footer-sync-bar">
            <div id="syncStatus" class="sync-status">🔄 Підключення до спільної бази...</div>
        </footer>
    `;

    const editModalHtml = `
        <div class="modal-backdrop" id="editModal" onclick="closeEditModalOnBackdrop(event)">
            <div class="modal-card">
                <div class="modal-header">
                    <h3>✏️ Редагувати дані учня</h3>
                    <button type="button" class="modal-close" onclick="closeEditModal()">&times;</button>
                </div>
                <form id="editStudentForm" onsubmit="saveEditedStudent(event)">
                    <input type="hidden" id="editStudentId">
                    <div class="form-grid">
                        <div class="form-group">
                            <label for="editStudentName">Ім'я та прізвище учня *</label>
                            <input type="text" id="editStudentName" required>
                        </div>
                        <div class="form-group">
                            <label for="editStudentGrade">Клас *</label>
                            <select id="editStudentGrade" required>
                                <option value="Дошкільнята">Дошкільнята</option>
                                <option value="1 клас">1 клас</option><option value="2 клас">2 клас</option>
                                <option value="3 клас">3 клас</option><option value="4 клас">4 клас</option>
                                <option value="5 клас">5 клас</option><option value="6 клас">6 клас</option>
                                <option value="7 клас">7 клас</option><option value="8 клас">8 клас</option>
                                <option value="9 клас">9 клас</option><option value="10 клас">10 клас</option>
                                <option value="11 клас">11 клас</option><option value="Дорослий">Дорослий</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="editTeacher">Викладач *</label>
                            <select id="editTeacher" required>
                                <option value="Інна">Інна</option>
                                <option value="Маша">Маша</option>
                                <option value="Надя">Надя</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="editCourse">Курс *</label>
                            <select id="editCourse" onchange="updateEditDefaultPrice()" required>
                                <option value="Англійська мова">Англійська мова</option>
                                <option value="Польська мова">Польська мова</option>
                                <option value="Підготовка до школи">Підготовка до школи</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="editCoursePrice">Вартість (грн/міс) *</label>
                            <input type="number" id="editCoursePrice" min="0" step="50" required>
                        </div>
                        <div class="form-group">
                            <label for="editStudyTime">Час навчання *</label>
                            <input type="time" id="editStudyTime" required>
                        </div>
                        <div class="form-group">
                            <label for="editPaidStatus">Оплата (<span class="current-month-inline"></span>)</label>
                            <select id="editPaidStatus">
                                <option value="paid">✅ Оплачено</option>
                                <option value="unpaid">❌ Не оплачено</option>
                                <option value="free">🎁 Безкоштовно</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-group" style="margin-top: 16px;">
                        <label>Дні навчання *</label>
                        <div class="days-selector" id="editDaysCheckboxes">
                            <label class="day-chip"><input type="checkbox" value="Пн"> Понеділок</label>
                            <label class="day-chip"><input type="checkbox" value="Вт"> Вівторок</label>
                            <label class="day-chip"><input type="checkbox" value="Ср"> Середа</label>
                            <label class="day-chip"><input type="checkbox" value="Чт"> Четвер</label>
                            <label class="day-chip"><input type="checkbox" value="Пт"> П'ятниця</label>
                            <label class="day-chip"><input type="checkbox" value="Сб"> Субота</label>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-outline" onclick="closeEditModal()">Скасувати</button>
                        <button type="submit" class="btn btn-primary">💾 Зберегти зміни</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('afterbegin', pinHtml);
    const app = document.getElementById('mainAppContainer');
    app.insertAdjacentHTML('afterbegin', headerHtml);
    app.insertAdjacentHTML('beforeend', footerHtml);
    document.body.insertAdjacentHTML('beforeend', editModalHtml);
}

function setupPwaAssets() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#1e3a8a');
    grad.addColorStop(1, '#2563eb');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 10;
    ctx.strokeRect(24, 24, 464, 464);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 74px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ЧАС НА', 256, 175);

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(106, 228, 300, 92, 20);
    else ctx.rect(106, 228, 300, 92);
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 76px Arial, sans-serif';
    ctx.fillText('МОВУ', 256, 277);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText('НАВЧАЛЬНИЙ ПРОСТІР', 256, 385);

    const pngDataUrl = canvas.toDataURL('image/png');
    const appleIcon = document.getElementById('appleTouchIcon');
    const favIcon = document.getElementById('favIcon');
    if (appleIcon) appleIcon.setAttribute('href', pngDataUrl);
    if (favIcon) favIcon.setAttribute('href', pngDataUrl);
}

function updatePinDots(isError = false) {
    document.querySelectorAll('#pinDots .pin-dot').forEach((dot, idx) => {
        dot.classList.remove('filled', 'error');
        if (isError) dot.classList.add('error');
        else if (idx < enteredPin.length) dot.classList.add('filled');
    });
}

function pressPinDigit(digit) {
    if (enteredPin.length >= ACCESS_PIN.length) return;
    enteredPin += digit;
    document.getElementById('pinErrorMsg').textContent = '';
    updatePinDots(false);

    if (enteredPin.length === ACCESS_PIN.length) {
        if (enteredPin === ACCESS_PIN) {
            sessionStorage.setItem(SESSION_AUTH_KEY, '1');
            unlockApp();
        } else {
            document.getElementById('pinErrorMsg').textContent = 'Невірний PIN-код. Спробуйте ще раз';
            updatePinDots(true);
            setTimeout(() => { enteredPin = ''; updatePinDots(false); }, 450);
        }
    }
}

function backspacePin() { enteredPin = enteredPin.slice(0, -1); document.getElementById('pinErrorMsg').textContent = ''; updatePinDots(false); }
function clearPin() { enteredPin = ''; document.getElementById('pinErrorMsg').textContent = ''; updatePinDots(false); }

function unlockApp() {
    document.getElementById('pinLockScreen').classList.add('hidden');
    document.getElementById('mainAppContainer').classList.remove('locked');
    updateMonthUI();
    loadFromFirebase(false);
    if (!syncTimer) syncTimer = setInterval(() => loadFromFirebase(true), 5000);
}

document.addEventListener('keydown', (e) => {
    const lockScreen = document.getElementById('pinLockScreen');
    if (!lockScreen || lockScreen.classList.contains('hidden')) return;
    if (e.key >= '0' && e.key <= '9') pressPinDigit(e.key);
    else if (e.key === 'Backspace') backspacePin();
    else if (e.key === 'Escape' || e.key === 'Delete') clearPin();
});

function updateMonthUI() {
    const input = document.getElementById('selectedMonthInput');
    if (input && input.value !== selectedMonth) input.value = selectedMonth;
    const label = formatMonthUkr(selectedMonth);
    document.querySelectorAll('.current-month-inline').forEach(el => el.textContent = label);
}

function changeMonth(delta) {
    let [year, month] = selectedMonth.split('-').map(n => parseInt(n, 10));
    month += delta;
    if (month > 12) { month = 1; year++; }
    else if (month < 1) { month = 12; year--; }
    selectedMonth = `${year}-${String(month).padStart(2, '0')}`;
    sessionStorage.setItem(SESSION_MONTH_KEY, selectedMonth);
    updateMonthUI();
    if (typeof pageRenderCallback === 'function') pageRenderCallback();
}

function onMonthInputChange() {
    const val = document.getElementById('selectedMonthInput').value;
    if (val) {
        selectedMonth = val;
        sessionStorage.setItem(SESSION_MONTH_KEY, selectedMonth);
        updateMonthUI();
        if (typeof pageRenderCallback === 'function') pageRenderCallback();
    }
}

function normalizePaymentStatus(rawValue) {
    if (rawValue === 'free') return 'free';
    if (rawValue === 'paid' || rawValue === true) return 'paid';
    return 'unpaid';
}

function getStudentPaymentStatus(student, monthKey = selectedMonth) {
    if (student.payments && typeof student.payments === 'object') {
        if (Object.prototype.hasOwnProperty.call(student.payments, monthKey)) {
            return normalizePaymentStatus(student.payments[monthKey]);
        }
        if (monthKey === INITIAL_MONTH_KEY && student.paid !== undefined) {
            return normalizePaymentStatus(student.paid);
        }
        return 'unpaid';
    }
    if (monthKey === INITIAL_MONTH_KEY && student.paid !== undefined) {
        return normalizePaymentStatus(student.paid);
    }
    return 'unpaid';
}

function getStudentPaymentDate(student, monthKey = selectedMonth) {
    return (student.paymentDates && typeof student.paymentDates === 'object')
        ? (student.paymentDates[monthKey] || '')
        : '';
}

function setStudentPaymentStatus(student, monthKey, status, customDate = null) {
    const normalized = normalizePaymentStatus(status);
    if (!student.payments || typeof student.payments !== 'object') {
        student.payments = {};
        if (student.paid !== undefined) student.payments[INITIAL_MONTH_KEY] = normalizePaymentStatus(student.paid);
    }
    if (!student.paymentDates || typeof student.paymentDates !== 'object') student.paymentDates = {};
    const prevStatus = getStudentPaymentStatus(student, monthKey);
    student.payments[monthKey] = normalized;

    if (normalized === 'paid') {
        if (customDate) student.paymentDates[monthKey] = customDate;
        else if (prevStatus !== 'paid' || !student.paymentDates[monthKey]) student.paymentDates[monthKey] = getLocalDateISO();
    } else {
        delete student.paymentDates[monthKey];
    }

    if (monthKey === INITIAL_MONTH_KEY) {
        student.paid = normalized === 'free' ? 'free' : (normalized === 'paid');
    }
}

function getStudentPrice(student) {
    return (typeof student.price === 'number' && !isNaN(student.price))
        ? student.price
        : (COURSE_PRICES[student.course] || 0);
}

function getStudentTeacher(student) { return student.teacher || 'Не вказано'; }
function getStudentGrade(student) { return student.grade || 'Не вказано'; }

function getCourseBadge(course) {
    if (course === 'Англійська мова') return `<span class="badge badge-en">Англійська</span>`;
    if (course === 'Польська мова') return `<span class="badge badge-pl">Польська</span>`;
    return `<span class="badge badge-prep">Підготовка до школи</span>`;
}

function getCourseCompactBadge(course) {
    if (course === 'Англійська мова') return `<span class="badge badge-en">Англ.</span>`;
    if (course === 'Польська мова') return `<span class="badge badge-pl">Польська</span>`;
    return `<span class="badge badge-prep">Підготовка</span>`;
}

function getCourseShortClass(course) {
    if (course === 'Англійська мова') return 'course-en';
    if (course === 'Польська мова') return 'course-pl';
    return 'course-prep';
}

function getPaymentButtonText(status) {
    if (status === 'paid') return '✅ Оплачено';
    if (status === 'free') return '🎁 Безкоштовно';
    return '❌ Не оплачено';
}

function setSyncStatus(type, text) {
    const el = document.getElementById('syncStatus');
    if (!el) return;
    el.className = 'sync-status ' + type;
    el.textContent = text;
}

async function loadFromFirebase(silent = false) {
    if (isSaving) return;
    try {
        const response = await fetch(FIREBASE_DB_URL + '?t=' + Date.now());
        if (!response.ok) throw new Error('Помилка доступу');
        const data = await response.json();
        let loadedList = [];
        if (Array.isArray(data)) loadedList = data.filter(item => item !== null);
        else if (data && typeof data === 'object') loadedList = Object.values(data).filter(item => item !== null);

        if (JSON.stringify(students) !== JSON.stringify(loadedList) || !silent) {
            students = loadedList;
            localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(students));
            if (typeof pageRenderCallback === 'function') pageRenderCallback();
        }
        const nowTime = new Date().toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
        setSyncStatus('online', `🟢 Спільна база підключена (оновлено о ${nowTime})`);
    } catch (err) {
        if (students.length === 0) {
            students = JSON.parse(localStorage.getItem(LOCAL_BACKUP_KEY)) || [];
            if (typeof pageRenderCallback === 'function') pageRenderCallback();
        }
        setSyncStatus('error', '⚠️ Немає зв’язку з Firebase (перевірте інтернет або Rules)');
    }
}

async function saveToFirebase() {
    isSaving = true;
    setSyncStatus('', '⏳ Збереження у спільну базу...');
    localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(students));
    try {
        const response = await fetch(FIREBASE_DB_URL, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(students)
        });
        if (!response.ok) throw new Error('Помилка запису');
        const nowTime = new Date().toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
        setSyncStatus('online', `🟢 Збережено для всіх (о ${nowTime})`);
    } catch (err) {
        setSyncStatus('error', '❌ Помилка збереження у базу!');
        alert('Не вдалося зберегти зміни у хмарну базу. Перевірте інтернет або Rules у Firebase.');
    } finally {
        isSaving = false;
    }
}

async function togglePayment(id) {
    await loadFromFirebase(true);
    const student = students.find(s => s.id === id);
    if (student) {
        const current = getStudentPaymentStatus(student, selectedMonth);
        const next = current === 'unpaid' ? 'paid' : (current === 'paid' ? 'free' : 'unpaid');
        setStudentPaymentStatus(student, selectedMonth, next);
        if (typeof pageRenderCallback === 'function') pageRenderCallback();
        await saveToFirebase();
    }
}

async function deleteStudent(id) {
    const student = students.find(s => s.id === id);
    const label = student ? `«${student.name}»` : 'цього учня';
    if (confirm(`Видалити ${label} зі списку та розкладу?`)) {
        await loadFromFirebase(true);
        students = students.filter(s => s.id !== id);
        if (typeof pageRenderCallback === 'function') pageRenderCallback();
        await saveToFirebase();
    }
}

function openEditModal(id) {
    const student = students.find(s => s.id === id);
    if (!student) return;
    document.getElementById('editStudentId').value = student.id;
    document.getElementById('editStudentName').value = student.name;
    document.getElementById('editStudentGrade').value = student.grade || '1 клас';
    document.getElementById('editTeacher').value = student.teacher || 'Інна';
    document.getElementById('editCourse').value = student.course;
    document.getElementById('editCoursePrice').value = getStudentPrice(student);
    document.getElementById('editStudyTime').value = student.time;
    document.getElementById('editPaidStatus').value = getStudentPaymentStatus(student, selectedMonth);

    const studentDays = Array.isArray(student.days) ? student.days : [];
    document.querySelectorAll('#editDaysCheckboxes input').forEach(cb => {
        cb.checked = studentDays.includes(cb.value);
    });
    document.getElementById('editModal').classList.add('open');
}

function closeEditModal() { document.getElementById('editModal').classList.remove('open'); }
function closeEditModalOnBackdrop(event) { if (event.target.id === 'editModal') closeEditModal(); }

function updateEditDefaultPrice() {
    const selectedCourse = document.getElementById('editCourse').value;
    if (document.getElementById('editPaidStatus').value !== 'free') {
        document.getElementById('editCoursePrice').value = COURSE_PRICES[selectedCourse] || 1500;
    }
}

async function saveEditedStudent(event) {
    event.preventDefault();
    const id = Number(document.getElementById('editStudentId').value);
    const name = document.getElementById('editStudentName').value.trim();
    const grade = document.getElementById('editStudentGrade').value;
    const teacher = document.getElementById('editTeacher').value;
    const course = document.getElementById('editCourse').value;
    const status = normalizePaymentStatus(document.getElementById('editPaidStatus').value);
    const price = status === 'free' ? 0 : (Number(document.getElementById('editCoursePrice').value) || 0);
    const time = document.getElementById('editStudyTime').value;
    const selectedDays = Array.from(document.querySelectorAll('#editDaysCheckboxes input:checked')).map(cb => cb.value);

    if (selectedDays.length === 0) {
        alert('Будь ласка, оберіть хоча б один день навчання!');
        return;
    }

    await loadFromFirebase(true);
    const index = students.findIndex(s => s.id === id);
    if (index !== -1) {
        const updated = { ...students[index], name, grade, teacher, course, price, days: selectedDays, time };
        setStudentPaymentStatus(updated, selectedMonth, status);
        students[index] = updated;
        closeEditModal();
        if (typeof pageRenderCallback === 'function') pageRenderCallback();
        await saveToFirebase();
    } else {
        closeEditModal();
        alert('Учня не знайдено.');
    }
}

function initApp(activePage, onRender) {
    pageRenderCallback = onRender;
    renderShell(activePage);
    setupPwaAssets();
    if (sessionStorage.getItem(SESSION_AUTH_KEY) === '1') {
        unlockApp();
    }
}
