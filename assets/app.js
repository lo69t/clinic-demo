/* ===== النواة المشتركة للديمو =====
 * كل حاجة بتتخزن في المتصفح (localStorage). مفيش سيرفر ولا قاعدة بيانات.
 * SITE و DATA بييجوا من data.js قبل الملف ده.
 */
(function () {
  'use strict';

  var SITE = window.SITE || {};
  var DATA = window.DATA || {};
  var KEY = '3m-demo:' + (SITE.key || 'demo');

  /* ---------- أدوات ---------- */
  function money(piasters) {
    var value = (Math.round(piasters) / 100);
    var parts = value.toFixed(2).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts[0] + '.' + parts[1] + ' ' + (SITE.currency || 'ج.م');
  }

  function hash(text) {
    var h = 5381;
    for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    return 'h' + (h >>> 0).toString(36);
  }

  function uid(prefix) {
    return prefix + '-' + Math.random().toString(36).slice(2, 6).toUpperCase() + Date.now().toString(36).slice(-3).toUpperCase();
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function el(tag, className, html) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (html !== undefined) node.innerHTML = html;
    return node;
  }

  function toast(message) {
    var box = $('#toast');
    if (!box) {
      box = el('div');
      box.id = 'toast';
      document.body.appendChild(box);
    }
    box.textContent = message;
    box.classList.add('show');
    clearTimeout(box._timer);
    box._timer = setTimeout(function () { box.classList.remove('show'); }, 2200);
  }

  /* ---------- التخزين ---------- */
  function blank() {
    return { users: [], session: null, carts: {}, orders: [], counter: 1000 };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return blank();
      var db = JSON.parse(raw);
      if (!db.users) db.users = [];
      if (!db.carts) db.carts = {};
      if (!db.orders) db.orders = [];
      if (!db.counter) db.counter = 1000;
      return db;
    } catch (error) {
      return blank();
    }
  }

  function save(db) {
    localStorage.setItem(KEY, JSON.stringify(db));
  }

  /* ---------- الحساب ---------- */
  function currentUser() {
    var db = load();
    if (!db.session) return null;
    for (var i = 0; i < db.users.length; i++) {
      if (db.users[i].email === db.session) return db.users[i];
    }
    return null;
  }

  function signup(data) {
    var db = load();
    var name = (data.name || '').trim();
    var email = (data.email || '').trim().toLowerCase();
    var phone = (data.phone || '').trim();
    var password = data.password || '';

    if (name.length < 3) return { ok: false, error: 'اكتب اسمك بالكامل' };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'الإيميل مش صحيح' };
    if (!/^01\d{9}$/.test(phone)) return { ok: false, error: 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01' };
    if (password.length < 6) return { ok: false, error: 'الباسورد لازم 6 حروف على الأقل' };
    for (var i = 0; i < db.users.length; i++) {
      if (db.users[i].email === email) return { ok: false, error: 'الإيميل ده متسجل قبل كده، جرّب تدخل' };
    }

    db.users.push({ name: name, email: email, phone: phone, pass: hash(password), created: new Date().toISOString() });
    db.session = email;
    mergeGuestCart(db, email);
    save(db);
    return { ok: true };
  }

  function login(email, password) {
    var db = load();
    email = (email || '').trim().toLowerCase();
    for (var i = 0; i < db.users.length; i++) {
      if (db.users[i].email === email) {
        if (db.users[i].pass !== hash(password || '')) return { ok: false, error: 'الباسورد غلط' };
        db.session = email;
        mergeGuestCart(db, email);
        save(db);
        return { ok: true };
      }
    }
    return { ok: false, error: 'مفيش حساب بالإيميل ده، اعمل حساب جديد' };
  }

  function logout() {
    var db = load();
    db.session = null;
    save(db);
  }

  function mergeGuestCart(db, email) {
    var guest = db.carts.guest || [];
    if (!guest.length) { db.carts.guest = []; return; }
    var mine = db.carts[email] || [];
    guest.forEach(function (line) {
      var found = false;
      for (var i = 0; i < mine.length; i++) {
        if (mine[i].id === line.id) { mine[i].qty += line.qty; found = true; break; }
      }
      if (!found) mine.push(line);
    });
    db.carts[email] = mine;
    db.carts.guest = [];
  }

  function requireLogin(nextPage) {
    var user = currentUser();
    if (user) return user;
    location.href = 'login.html?next=' + encodeURIComponent(nextPage || location.pathname.split('/').pop() || 'index.html');
    return null;
  }

  /* ---------- الكتالوج ---------- */
  function items() { return DATA.items || []; }
  function doctors() { return DATA.doctors || []; }

  function findItem(id) {
    var list = items();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function findDoctor(id) {
    var list = doctors();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ---------- السلة ---------- */
  function cartOwner(db) {
    return db.session || 'guest';
  }

  function cart() {
    var db = load();
    return db.carts[cartOwner(db)] || [];
  }

  function saveCart(lines) {
    var db = load();
    db.carts[cartOwner(db)] = lines;
    save(db);
  }

  function addToCart(id, qty) {
    var item = findItem(id);
    if (!item) return;
    var lines = cart();
    var step = qty || 1;
    var found = false;
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].id === id) { lines[i].qty += step; found = true; break; }
    }
    if (!found) lines.push({ id: id, qty: step });
    saveCart(lines);
    paintHeader();
    toast('اتضاف للسلة: ' + item.name);
  }

  function setQty(id, qty) {
    var lines = cart().map(function (line) {
      if (line.id === id) line.qty = Math.max(0, qty);
      return line;
    }).filter(function (line) { return line.qty > 0; });
    saveCart(lines);
    paintHeader();
  }

  function removeFromCart(id) {
    saveCart(cart().filter(function (line) { return line.id !== id; }));
    paintHeader();
  }

  function clearCart() { saveCart([]); paintHeader(); }

  function cartLines() {
    return cart().map(function (line) {
      var item = findItem(line.id);
      if (!item) return null;
      return { id: item.id, name: item.name, unit: item.unit || '', price: item.price, qty: line.qty, total: item.price * line.qty };
    }).filter(Boolean);
  }

  function cartCount() {
    return cart().reduce(function (n, line) { return n + line.qty; }, 0);
  }

  function cartTotals() {
    var subtotal = cartLines().reduce(function (sum, line) { return sum + line.total; }, 0);
    var delivery = 0;
    if (SITE.mode === 'shop') {
      delivery = SITE.deliveryFee || 0;
      if (SITE.freeDeliveryOver && subtotal >= SITE.freeDeliveryOver) delivery = 0;
      if (subtotal === 0) delivery = 0;
    }
    return { subtotal: subtotal, delivery: delivery, total: subtotal + delivery };
  }

  /* ---------- الطلبات والحجوزات ---------- */
  function placeOrder(details) {
    var user = currentUser();
    if (!user) return { ok: false, error: 'لازم تسجل دخول الأول' };
    var lines = cartLines();
    if (!lines.length) return { ok: false, error: 'السلة فاضية' };
    if (!details.address || details.address.trim().length < 6) return { ok: false, error: 'اكتب العنوان بالتفصيل' };
    if (!/^01\d{9}$/.test((details.phone || '').trim())) return { ok: false, error: 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01' };

    var db = load();
    db.counter = (db.counter || 1000) + 1;
    var totals = cartTotals();
    var order = {
      id: (SITE.prefix || 'ORD') + '-' + db.counter,
      kind: 'order',
      user: user.email,
      userName: user.name,
      items: lines,
      subtotal: totals.subtotal,
      delivery: totals.delivery,
      total: totals.total,
      address: details.address.trim(),
      phone: details.phone.trim(),
      note: (details.note || '').trim(),
      status: 'تم الاستلام',
      created: new Date().toISOString()
    };
    db.orders.unshift(order);
    db.carts[user.email] = [];
    save(db);
    paintHeader();
    return { ok: true, order: order };
  }

  function book(details) {
    var user = currentUser();
    if (!user) return { ok: false, error: 'لازم تسجل دخول الأول' };
    var doctor = findDoctor(details.doctorId);
    if (!doctor) return { ok: false, error: 'اختار دكتور' };
    if (!details.day || !details.time) return { ok: false, error: 'اختار ميعاد' };
    if (!details.patient || details.patient.trim().length < 3) return { ok: false, error: 'اكتب اسم المريض' };
    if (!/^01\d{9}$/.test((details.phone || '').trim())) return { ok: false, error: 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01' };

    var db = load();
    var taken = db.orders.some(function (order) {
      return order.kind === 'booking' && order.doctorId === doctor.id && order.day === details.day && order.time === details.time;
    });
    if (taken) return { ok: false, error: 'الميعاد ده اتحجز، اختار ميعاد تاني' };

    db.counter = (db.counter || 1000) + 1;
    var booking = {
      id: (SITE.prefix || 'BK') + '-' + db.counter,
      kind: 'booking',
      user: user.email,
      userName: user.name,
      doctorId: doctor.id,
      doctorName: doctor.name,
      specialty: doctor.specialty,
      day: details.day,
      time: details.time,
      fee: doctor.fee,
      patient: details.patient.trim(),
      phone: details.phone.trim(),
      note: (details.note || '').trim(),
      status: 'محجوز',
      created: new Date().toISOString()
    };
    db.orders.unshift(booking);
    save(db);
    paintHeader();
    return { ok: true, order: booking };
  }

  function cancelBooking(id) {
    var db = load();
    var user = currentUser();
    if (!user) return;
    db.orders = db.orders.map(function (order) {
      if (order.id === id && order.user === user.email && order.kind === 'booking') order.status = 'ملغي';
      return order;
    });
    save(db);
    paintHeader();
  }

  function myOrders() {
    var user = currentUser();
    if (!user) return [];
    return load().orders.filter(function (order) { return order.user === user.email; });
  }

  function allBookings() {
    return load().orders.filter(function (order) { return order.kind === 'booking'; });
  }

  /* ---------- التواريخ ---------- */
  var DAY_NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var MONTH_NAMES = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  function nextDays(count) {
    var out = [];
    var today = new Date();
    for (var i = 0; i < count; i++) {
      var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      out.push({
        key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
        dayName: DAY_NAMES[d.getDay()],
        label: d.getDate() + ' ' + MONTH_NAMES[d.getMonth()]
      });
    }
    return out;
  }

  function prettyDate(key) {
    var parts = String(key).split('-');
    if (parts.length !== 3) return key;
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return DAY_NAMES[d.getDay()] + ' ' + d.getDate() + ' ' + MONTH_NAMES[d.getMonth()];
  }

  function prettyTime(iso) {
    var d = new Date(iso);
    return d.getDate() + ' ' + MONTH_NAMES[d.getMonth()] + ' — ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  /* ---------- الترويسة والفوتر ---------- */
  function paintHeader() {
    var host = $('#app-header');
    if (!host) return;
    var user = currentUser();
    var nav = [];
    nav.push('<a href="index.html"' + (page() === 'home' ? ' class="active"' : '') + '>' + (SITE.mode === 'clinic' ? 'الأطباء' : 'المنيو') + '</a>');
    if (SITE.mode === 'shop') {
      var count = cartCount();
      nav.push('<a href="cart.html" class="cart-link' + (page() === 'cart' ? ' active' : '') + '">السلة' + (count ? ' <span class="badge-count">' + count + '</span>' : '') + '</a>');
    } else {
      var bookings = myOrders().filter(function (o) { return o.status === 'محجوز'; }).length;
      nav.push('<a href="orders.html" class="cart-link' + (page() === 'orders' ? ' active' : '') + '">مواعيدي' + (bookings ? ' <span class="badge-count">' + bookings + '</span>' : '') + '</a>');
    }
    if (SITE.mode === 'shop') {
      nav.push('<a href="orders.html"' + (page() === 'orders' ? ' class="active"' : '') + '>طلباتي</a>');
    }
    if (user) {
      nav.push('<span class="user-chip">' + escapeHtml(user.name.split(' ')[0]) + '</span>');
      nav.push('<a href="#" id="logout-link">خروج</a>');
    } else {
      nav.push('<a href="login.html"' + (page() === 'login' ? ' class="active"' : '') + '>دخول / حساب جديد</a>');
    }

    host.innerHTML =
      '<div class="wrap">' +
        '<a class="brand" href="index.html">' +
          '<span class="brand-mark">' + (SITE.mark || '3M') + '</span>' +
          '<span><span class="brand-name">' + escapeHtml(SITE.name) + '</span>' +
          '<span class="brand-sub">' + escapeHtml(SITE.tagline || '') + '</span></span>' +
        '</a>' +
        '<nav class="nav">' + nav.join('') + '</nav>' +
      '</div>';

    var logoutLink = $('#logout-link');
    if (logoutLink) {
      logoutLink.addEventListener('click', function (event) {
        event.preventDefault();
        logout();
        toast('خرجت من الحساب');
        setTimeout(function () { location.href = 'index.html'; }, 500);
      });
    }
  }

  function paintFooter() {
    var host = $('#app-footer');
    if (!host) return;
    host.innerHTML = '<div class="wrap">' +
      '<span>' + escapeHtml(SITE.name) + ' — نسخة تجريبية. البيانات بتتخزن في المتصفح على جهازك.</span>' +
      '<span>صفحة ديمو بدون سيرفر</span>' +
      '</div>';
  }

  function escapeHtml(text) {
    return String(text === undefined || text === null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function page() {
    var name = location.pathname.split('/').pop() || 'index.html';
    if (name === '' || name === 'index.html') return 'home';
    return name.replace('.html', '');
  }

  function param(name) {
    return new URLSearchParams(location.search).get(name);
  }

  /* ---------- صفحات ---------- */
  function renderHome() {
    var mount = $('#catalog');
    if (!mount) return;

    if (SITE.mode === 'clinic') return renderDoctors(mount);

    var state = { cat: 'all', q: '' };
    var chips = $('#chips');
    var search = $('#search');

    function paint() {
      var list = items().filter(function (item) {
        var okCat = state.cat === 'all' || item.cat === state.cat;
        var okQ = !state.q || (item.name + ' ' + (item.desc || '')).indexOf(state.q) !== -1;
        return okCat && okQ;
      });

      mount.innerHTML = '';
      if (!list.length) {
        mount.innerHTML = '<div class="empty card"><b>مفيش نتايج</b>جرّب كلمة تانية أو اختار قسم مختلف.</div>';
        return;
      }
      var grid = el('div', 'grid');
      list.forEach(function (item) {
        var card = el('article', 'item');
        card.innerHTML =
          '<div class="item-top"><span class="item-letter">' + escapeHtml((item.name || '؟').trim().slice(0, 2)) + '</span></div>' +
          '<div class="item-body">' +
            '<h3>' + escapeHtml(item.name) + '</h3>' +
            '<p class="item-desc">' + escapeHtml(item.desc || '') + '</p>' +
            '<div class="item-foot">' +
              '<span class="price">' + money(item.price) + (item.unit ? ' <small>/ ' + escapeHtml(item.unit) + '</small>' : '') + '</span>' +
              '<button class="btn small" data-add="' + item.id + '">أضف للسلة</button>' +
            '</div>' +
          '</div>';
        grid.appendChild(card);
      });
      mount.appendChild(grid);
    }

    if (chips) {
      chips.innerHTML = '';
      var all = el('button', 'active', 'الكل');
      all.addEventListener('click', function () {
        state.cat = 'all';
        $$('#chips button').forEach(function (b) { b.classList.remove('active'); });
        all.classList.add('active');
        paint();
      });
      chips.appendChild(all);
      (DATA.categories || []).forEach(function (cat) {
        var button = el('button', '', escapeHtml(cat.name));
        button.addEventListener('click', function () {
          state.cat = cat.id;
          $$('#chips button').forEach(function (b) { b.classList.remove('active'); });
          button.classList.add('active');
          paint();
        });
        chips.appendChild(button);
      });
    }

    if (search) {
      search.addEventListener('input', function () {
        state.q = search.value.trim();
        paint();
      });
    }

    mount.addEventListener('click', function (event) {
      var button = event.target.closest('[data-add]');
      if (!button) return;
      addToCart(button.getAttribute('data-add'), 1);
    });

    paint();
  }

  function renderDoctors(mount) {
    var days = nextDays(6);
    var state = { day: days[0].key };

    mount.innerHTML = '';

    var dayRow = el('div', 'day-row');
    days.forEach(function (day, index) {
      var button = el('button', index === 0 ? 'active' : '', escapeHtml(day.dayName) + ' ' + escapeHtml(day.label));
      button.addEventListener('click', function () {
        state.day = day.key;
        $$('.day-row button').forEach(function (b) { b.classList.remove('active'); });
        button.classList.add('active');
        paintSlots();
      });
      dayRow.appendChild(button);
    });
    mount.appendChild(dayRow);

    var list = el('div', 'grid');
    list.style.gridTemplateColumns = '1fr';
    doctors().forEach(function (doctor) {
      var card = el('div', 'doc');
      card.innerHTML =
        '<div class="avatar">' + escapeHtml(doctor.initials || doctor.name.slice(0, 2)) + '</div>' +
        '<div><h3>' + escapeHtml(doctor.name) + '</h3>' +
        '<div class="spec">' + escapeHtml(doctor.specialty) + ' · الكشف ' + money(doctor.fee) + '</div>' +
        '<div class="slots" data-doctor="' + doctor.id + '"></div></div>' +
        '<div></div>';
      list.appendChild(card);
    });
    mount.appendChild(list);

    function paintSlots() {
      var taken = allBookings().filter(function (b) { return b.status !== 'ملغي'; });
      $$('.slots').forEach(function (slotHost) {
        var doctorId = slotHost.getAttribute('data-doctor');
        slotHost.innerHTML = '';
        (SITE.slots || ['10:00', '11:00', '12:00', '16:00', '17:00', '18:00', '19:00']).forEach(function (time) {
          var isTaken = taken.some(function (b) { return b.doctorId === doctorId && b.day === state.day && b.time === time; });
          var button = el('button', isTaken ? 'taken' : '', time);
          if (!isTaken) {
            button.addEventListener('click', function () {
              location.href = 'checkout.html?doctor=' + encodeURIComponent(doctorId) + '&day=' + encodeURIComponent(state.day) + '&time=' + encodeURIComponent(time);
            });
          }
          slotHost.appendChild(button);
        });
      });
    }
    paintSlots();
  }

  function renderLogin() {
    var tabs = $$('.tabs button');
    var loginForm = $('#login-form');
    var signupForm = $('#signup-form');
    var next = param('next') || 'index.html';

    if (currentUser()) {
      location.replace(next);
      return;
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        var which = tab.getAttribute('data-tab');
        loginForm.style.display = which === 'login' ? '' : 'none';
        signupForm.style.display = which === 'signup' ? '' : 'none';
      });
    });

    loginForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var error = $('#login-error');
      var result = login($('#login-email').value, $('#login-password').value);
      if (!result.ok) { error.textContent = result.error; return; }
      error.textContent = '';
      toast('أهلاً بيك');
      setTimeout(function () { location.href = next; }, 400);
    });

    signupForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var error = $('#signup-error');
      var result = signup({
        name: $('#signup-name').value,
        email: $('#signup-email').value,
        phone: $('#signup-phone').value,
        password: $('#signup-password').value
      });
      if (!result.ok) { error.textContent = result.error; return; }
      error.textContent = '';
      toast('اتعمل الحساب، أهلاً بيك');
      setTimeout(function () { location.href = next; }, 500);
    });
  }

  function renderCart() {
    var mount = $('#cart-body');
    if (!mount) return;
    var summary = $('#cart-summary');

    function paint() {
      var lines = cartLines();
      if (!lines.length) {
        mount.innerHTML = '<div class="empty card"><b>السلة فاضية</b>اختار من المنيو الأول وارجع هنا.<div style="margin-top:14px"><a class="btn" href="index.html">روح للمنيو</a></div></div>';
        summary.innerHTML = '';
        return;
      }

      mount.innerHTML = '';
      var card = el('div', 'card');
      lines.forEach(function (line) {
        var row = el('div', 'cart-line');
        row.innerHTML =
          '<div><div class="name">' + escapeHtml(line.name) + '</div>' +
          '<div class="unit">' + money(line.price) + (line.unit ? ' / ' + escapeHtml(line.unit) : '') + '</div>' +
          '<button class="link-danger" data-remove="' + line.id + '">شيل من السلة</button></div>' +
          '<div class="qty"><button data-dec="' + line.id + '">−</button><span>' + line.qty + '</span><button data-inc="' + line.id + '">+</button></div>' +
          '<div class="price">' + money(line.total) + '</div>';
        card.appendChild(row);
      });
      mount.appendChild(card);

      var totals = cartTotals();
      summary.innerHTML =
        '<div class="row"><span>المجموع</span><span>' + money(totals.subtotal) + '</span></div>' +
        '<div class="row"><span>التوصيل</span><span>' + (totals.delivery ? money(totals.delivery) : 'مجانًا') + '</span></div>' +
        '<div class="row total"><span>الإجمالي</span><span>' + money(totals.total) + '</span></div>' +
        '<div style="margin-top:16px"><a class="btn block" href="checkout.html">إتمام الطلب</a></div>' +
        '<div style="margin-top:10px"><a class="btn ghost block" href="index.html">أضف حاجات تانية</a></div>';
    }

    mount.addEventListener('click', function (event) {
      var inc = event.target.closest('[data-inc]');
      var dec = event.target.closest('[data-dec]');
      var remove = event.target.closest('[data-remove]');
      if (inc) {
        var id = inc.getAttribute('data-inc');
        var line = cart().filter(function (l) { return l.id === id; })[0];
        setQty(id, (line ? line.qty : 0) + 1);
        paint();
      } else if (dec) {
        var id2 = dec.getAttribute('data-dec');
        var line2 = cart().filter(function (l) { return l.id === id2; })[0];
        setQty(id2, (line2 ? line2.qty : 0) - 1);
        paint();
      } else if (remove) {
        removeFromCart(remove.getAttribute('data-remove'));
        paint();
      }
    });

    paint();
  }

  function renderCheckout() {
    var mount = $('#checkout-body');
    if (!mount) return;
    var user = requireLogin('checkout.html' + location.search);
    if (!user) return;

    if (SITE.mode === 'clinic') return renderBookingCheckout(mount, user);

    var lines = cartLines();
    if (!lines.length) {
      mount.innerHTML = '<div class="empty card"><b>السلة فاضية</b>مش هينفع تكمل طلب من غير حاجات.<div style="margin-top:14px"><a class="btn" href="index.html">روح للمنيو</a></div></div>';
      return;
    }

    var totals = cartTotals();
    mount.innerHTML =
      '<div class="grid" style="grid-template-columns:1.1fr .9fr;align-items:start">' +
        '<form class="card" id="order-form" novalidate>' +
          '<h2 style="margin-bottom:14px">بيانات التوصيل</h2>' +
          '<div class="field"><label for="c-name">الاسم</label><input id="c-name" value="' + escapeHtml(user.name) + '" required></div>' +
          '<div class="two">' +
            '<div class="field"><label for="c-phone">الموبايل</label><input id="c-phone" inputmode="tel" value="' + escapeHtml(user.phone) + '" required></div>' +
            '<div class="field"><label for="c-area">المنطقة</label><input id="c-area" placeholder="مثال: برج العرب" required></div>' +
          '</div>' +
          '<div class="field"><label for="c-address">العنوان بالتفصيل</label><input id="c-address" placeholder="الشارع، رقم العمارة، الدور" required></div>' +
          '<div class="field"><label for="c-note">ملاحظات (اختياري)</label><input id="c-note" placeholder="مثال: من غير بصل"></div>' +
          '<div class="error" id="checkout-error"></div>' +
          '<button class="btn block" type="submit">تأكيد الطلب</button>' +
          '<p class="hint">الدفع عند الاستلام. مفيش دفع أونلاين في النسخة التجريبية دي.</p>' +
        '</form>' +
        '<aside class="card">' +
          '<h2 style="margin-bottom:12px">ملخص الطلب</h2>' +
          lines.map(function (line) {
            return '<div class="row" style="display:flex;justify-content:space-between;padding-block:6px;font-size:15px">' +
              '<span>' + escapeHtml(line.name) + ' × ' + line.qty + '</span><span>' + money(line.total) + '</span></div>';
          }).join('') +
          '<div class="summary">' +
            '<div class="row"><span>المجموع</span><span>' + money(totals.subtotal) + '</span></div>' +
            '<div class="row"><span>التوصيل</span><span>' + (totals.delivery ? money(totals.delivery) : 'مجانًا') + '</span></div>' +
            '<div class="row total"><span>الإجمالي</span><span>' + money(totals.total) + '</span></div>' +
          '</div>' +
        '</aside>' +
      '</div>';

    $('#order-form').addEventListener('submit', function (event) {
      event.preventDefault();
      var error = $('#checkout-error');
      var address = $('#c-area').value.trim() + ' — ' + $('#c-address').value.trim();
      var result = placeOrder({
        address: address,
        phone: $('#c-phone').value,
        note: $('#c-note').value
      });
      if (!result.ok) { error.textContent = result.error; return; }
      error.textContent = '';
      showOrderSuccess(result.order);
    });
  }

  function renderBookingCheckout(mount, user) {
    var doctor = findDoctor(param('doctor'));
    var day = param('day');
    var time = param('time');
    if (!doctor || !day || !time) {
      mount.innerHTML = '<div class="empty card"><b>مفيش ميعاد مختار</b>ارجع لصفحة الأطباء واختار ميعاد.<div style="margin-top:14px"><a class="btn" href="index.html">اختار دكتور</a></div></div>';
      return;
    }

    mount.innerHTML =
      '<div class="grid" style="grid-template-columns:1.1fr .9fr;align-items:start">' +
        '<form class="card" id="booking-form" novalidate>' +
          '<h2 style="margin-bottom:14px">بيانات الحجز</h2>' +
          '<div class="field"><label for="b-patient">اسم المريض</label><input id="b-patient" value="' + escapeHtml(user.name) + '" required></div>' +
          '<div class="field"><label for="b-phone">الموبايل</label><input id="b-phone" inputmode="tel" value="' + escapeHtml(user.phone) + '" required></div>' +
          '<div class="field"><label for="b-note">ملاحظات للطبيب (اختياري)</label><input id="b-note" placeholder="مثال: متابعة"></div>' +
          '<div class="error" id="booking-error"></div>' +
          '<button class="btn block" type="submit">تأكيد الحجز</button>' +
          '<p class="hint">الكشف بيتدفع في العيادة. النسخة دي تجريبية ومفيش دفع أونلاين.</p>' +
        '</form>' +
        '<aside class="card">' +
          '<h2 style="margin-bottom:12px">ملخص الحجز</h2>' +
          '<div style="display:flex;gap:12px;align-items:center;margin-bottom:12px">' +
            '<div class="avatar" style="width:52px;height:52px;border-radius:14px;background:color-mix(in srgb,var(--accent) 35%,#fff);display:grid;place-items:center;font-family:var(--font-head);font-weight:800">' + escapeHtml(doctor.initials || doctor.name.slice(0, 2)) + '</div>' +
            '<div><b>' + escapeHtml(doctor.name) + '</b><div class="spec">' + escapeHtml(doctor.specialty) + '</div></div>' +
          '</div>' +
          '<div class="row" style="display:flex;justify-content:space-between;padding-block:6px"><span>اليوم</span><span>' + escapeHtml(prettyDate(day)) + '</span></div>' +
          '<div class="row" style="display:flex;justify-content:space-between;padding-block:6px"><span>الساعة</span><span>' + escapeHtml(time) + '</span></div>' +
          '<div class="row total" style="display:flex;justify-content:space-between;border-top:2px solid var(--ink);margin-top:10px;padding-top:10px;font-weight:800"><span>الكشف</span><span>' + money(doctor.fee) + '</span></div>' +
        '</aside>' +
      '</div>';

    $('#booking-form').addEventListener('submit', function (event) {
      event.preventDefault();
      var error = $('#booking-error');
      var result = book({
        doctorId: doctor.id,
        day: day,
        time: time,
        patient: $('#b-patient').value,
        phone: $('#b-phone').value,
        note: $('#b-note').value
      });
      if (!result.ok) { error.textContent = result.error; return; }
      error.textContent = '';
      showBookingSuccess(result.order);
    });
  }

  function showOrderSuccess(order) {
    var mount = $('#checkout-body');
    mount.innerHTML =
      '<div class="card" style="text-align:center;max-width:640px;margin-inline:auto">' +
        '<div style="font-size:44px">✅</div>' +
        '<h2 style="margin:8px 0">تم استلام طلبك</h2>' +
        '<p style="color:var(--muted);margin:0 0 6px">رقم الطلب</p>' +
        '<div style="font-family:var(--font-head);font-size:28px;font-weight:900;letter-spacing:1px;direction:ltr">' + escapeHtml(order.id) + '</div>' +
        '<div class="summary" style="text-align:start;margin-top:18px">' +
          order.items.map(function (line) {
            return '<div class="row"><span>' + escapeHtml(line.name) + ' × ' + line.qty + '</span><span>' + money(line.total) + '</span></div>';
          }).join('') +
          '<div class="row"><span>التوصيل</span><span>' + (order.delivery ? money(order.delivery) : 'مجانًا') + '</span></div>' +
          '<div class="row total"><span>الإجمالي</span><span>' + money(order.total) + '</span></div>' +
        '</div>' +
        '<p class="hint">التوصيل إلى: ' + escapeHtml(order.address) + '</p>' +
        '<div style="display:flex;gap:10px;justify-content:center;margin-top:18px;flex-wrap:wrap">' +
          '<a class="btn" href="orders.html">شوف طلباتي</a>' +
          '<a class="btn ghost" href="index.html">اطلب تاني</a>' +
        '</div>' +
      '</div>';
    paintHeader();
  }

  function showBookingSuccess(booking) {
    var mount = $('#checkout-body');
    mount.innerHTML =
      '<div class="card" style="text-align:center;max-width:620px;margin-inline:auto">' +
        '<div style="font-size:44px">📅</div>' +
        '<h2 style="margin:8px 0">تم حجز الميعاد</h2>' +
        '<p style="color:var(--muted);margin:0 0 6px">رقم الحجز</p>' +
        '<div style="font-family:var(--font-head);font-size:26px;font-weight:900;direction:ltr">' + escapeHtml(booking.id) + '</div>' +
        '<div class="summary" style="text-align:start;margin-top:18px">' +
          '<div class="row"><span>الطبيب</span><span>' + escapeHtml(booking.doctorName) + '</span></div>' +
          '<div class="row"><span>التخصص</span><span>' + escapeHtml(booking.specialty) + '</span></div>' +
          '<div class="row"><span>اليوم</span><span>' + escapeHtml(prettyDate(booking.day)) + '</span></div>' +
          '<div class="row"><span>الساعة</span><span>' + escapeHtml(booking.time) + '</span></div>' +
          '<div class="row total"><span>الكشف</span><span>' + money(booking.fee) + '</span></div>' +
        '</div>' +
        '<div style="display:flex;gap:10px;justify-content:center;margin-top:18px;flex-wrap:wrap">' +
          '<a class="btn" href="orders.html">مواعيدي</a>' +
          '<a class="btn ghost" href="index.html">احجز تاني</a>' +
        '</div>' +
      '</div>';
    paintHeader();
  }

  function renderOrders() {
    var mount = $('#orders-body');
    if (!mount) return;
    var user = currentUser();
    if (!user) {
      mount.innerHTML = '<div class="empty card"><b>محتاج تسجل دخول</b>عشان تشوف ' + (SITE.mode === 'clinic' ? 'مواعيدك' : 'طلباتك') + '.<div style="margin-top:14px"><a class="btn" href="login.html?next=orders.html">دخول</a></div></div>';
      return;
    }
    var list = myOrders();
    if (!list.length) {
      mount.innerHTML = '<div class="empty card"><b>مفيش ' + (SITE.mode === 'clinic' ? 'مواعيد' : 'طلبات') + ' لسه</b>' +
        (SITE.mode === 'clinic' ? 'اختار دكتور واحجز ميعاد.' : 'اختار من المنيو واطلب.') +
        '<div style="margin-top:14px"><a class="btn" href="index.html">' + (SITE.mode === 'clinic' ? 'الأطباء' : 'المنيو') + '</a></div></div>';
      return;
    }

    mount.innerHTML = '';
    list.forEach(function (order) {
      var box = el('div', 'order');
      if (order.kind === 'booking') {
        box.innerHTML =
          '<div class="order-head">' +
            '<span class="order-id">' + escapeHtml(order.id) + '</span>' +
            '<span>' + escapeHtml(prettyDate(order.day)) + ' — ' + escapeHtml(order.time) + '</span>' +
            '<span class="status"' + (order.status === 'ملغي' ? ' style="background:#FEE4E2;color:#B42318"' : '') + '>' + escapeHtml(order.status) + '</span>' +
          '</div>' +
          '<div class="order-body">' +
            '<table><tbody>' +
              '<tr><td>' + escapeHtml(order.doctorName) + ' — ' + escapeHtml(order.specialty) + '</td><td>' + money(order.fee) + '</td></tr>' +
              '<tr><td>المريض: ' + escapeHtml(order.patient) + '</td><td>' + escapeHtml(order.phone) + '</td></tr>' +
              (order.note ? '<tr><td>ملاحظات: ' + escapeHtml(order.note) + '</td><td></td></tr>' : '') +
            '</tbody></table>' +
            (order.status === 'محجوز' ? '<div style="margin-top:12px"><button class="btn ghost small" data-cancel="' + order.id + '">إلغاء الحجز</button></div>' : '') +
          '</div>';
      } else {
        box.innerHTML =
          '<div class="order-head">' +
            '<span class="order-id">' + escapeHtml(order.id) + '</span>' +
            '<span>' + escapeHtml(prettyTime(order.created)) + '</span>' +
            '<span class="status">' + escapeHtml(order.status) + '</span>' +
          '</div>' +
          '<div class="order-body">' +
            '<table><tbody>' +
              order.items.map(function (line) {
                return '<tr><td>' + escapeHtml(line.name) + ' × ' + line.qty + '</td><td>' + money(line.total) + '</td></tr>';
              }).join('') +
              '<tr><td>التوصيل</td><td>' + (order.delivery ? money(order.delivery) : 'مجانًا') + '</td></tr>' +
              '<tr><td><b>الإجمالي</b></td><td><b>' + money(order.total) + '</b></td></tr>' +
            '</tbody></table>' +
            '<p class="hint" style="margin:10px 0 0">التوصيل إلى: ' + escapeHtml(order.address) + '</p>' +
          '</div>';
      }
      mount.appendChild(box);
    });

    mount.addEventListener('click', function (event) {
      var cancel = event.target.closest('[data-cancel]');
      if (!cancel) return;
      if (!confirm('تلغي الحجز ده؟')) return;
      cancelBooking(cancel.getAttribute('data-cancel'));
      toast('اتلغى الحجز');
      renderOrders();
    });
  }

  /* ---------- التشغيل ---------- */
  function boot() {
    paintHeader();
    paintFooter();
    var name = page();
    if (name === 'home') renderHome();
    else if (name === 'login') renderLogin();
    else if (name === 'cart') renderCart();
    else if (name === 'checkout') renderCheckout();
    else if (name === 'orders') renderOrders();
  }

  window.App = {
    money: money,
    boot: boot,
    toast: toast,
    addToCart: addToCart,
    cartLines: cartLines,
    cartTotals: cartTotals,
    cartCount: cartCount,
    currentUser: currentUser,
    signup: signup,
    login: login,
    logout: logout,
    placeOrder: placeOrder,
    book: book,
    myOrders: myOrders,
    prettyDate: prettyDate
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
