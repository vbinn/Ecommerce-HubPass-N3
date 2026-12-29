(function () {
    'use strict';

    const form = document.getElementById('home-search');
    if (!form) return;

    const date = document.getElementById('s-date');
    const start = document.getElementById('s-start');
    const hours = document.getElementById('s-hours');
    const button = document.getElementById('s-submit');
    const note = document.getElementById('s-availability');

    let requestId = 0;
    let loading = false;
    let loadedDate = date.value;

    function message(text) {
        note.textContent = text;
        note.hidden = !text;
    }

    function empty(text) {
        start.replaceChildren(
            new Option('Không còn giờ phù hợp', '')
        );
        hours.replaceChildren(
            new Option('Không có thời lượng', '')
        );

        start.disabled = true;
        hours.disabled = true;
        button.disabled = true;
        loadedDate = '';

        message(text);
    }

    function updateHours(previous) {
        const selected = start.selectedOptions[0];

        const allowed = (selected?.dataset.hours || '')
            .split(',')
            .filter(Boolean);

        hours.replaceChildren();

        for (const h of allowed) {
            hours.add(new Option(h + ' giờ', h));
        }

        if (allowed.includes(previous)) {
            hours.value = previous;
        }

        if (!allowed.length) {
            hours.add(new Option('Không có thời lượng', ''));
        }

        hours.disabled = !allowed.length;
        button.disabled = !start.value || !hours.value;

        message(
            button.disabled
                ? 'Không còn khung giờ đặt hợp lệ.'
                : ''
        );
    }

    function currentSignature() {
        return Array.from(start.options)
            .filter(o => o.value)
            .map(o => o.value + ':' + o.dataset.hours)
            .join(';');
    }

    async function refresh(changedDate = false) {
        const id = ++requestId;
        const day = date.value;
        const previousStart = start.value;
        const previousHours = hours.value;

        if (!day || !date.checkValidity()) {
            loading = false;
            empty('Vui lòng chọn ngày hợp lệ.');
            return;
        }

        loading = true;

        if (changedDate) {
            empty('Đang kiểm tra khung giờ...');
        }

        try {
            const response = await fetch(
                '/api/booking-options?date=' +
                encodeURIComponent(day),
                { cache: 'no-store' }
            );

            if (!response.ok) {
                throw new Error('Không tải được khung giờ');
            }

            const data = await response.json();

            if (id !== requestId || date.value !== day) return;

            const slots = data.slots;
            const signature = slots
                .map(s => s.start + ':' + s.hours.join(','))
                .join(';');

            if (
                !changedDate &&
                loadedDate === day &&
                signature === currentSignature()
            ) return;

            const preferredStart = changedDate
                ? previousStart : start.value;

            const preferredHours = changedDate
                ? previousHours : hours.value;

            if (!slots.length) {
                empty('Ngày đã chọn không còn khung giờ đặt hợp lệ.');
                loadedDate = day;
                return;
            }

            start.replaceChildren();

            for (const slot of slots) {
                const option = new Option(slot.start, slot.start);
                option.dataset.hours = slot.hours.join(',');
                start.add(option);
            }

            if (slots.some(s => s.start === preferredStart)) {
                start.value = preferredStart;
            }

            start.disabled = false;
            loadedDate = day;

            updateHours(preferredHours);

        } catch (error) {
            if (id === requestId) {
                empty('Không tải được khung giờ. Vui lòng thử lại.');
            }
        } finally {
            if (id === requestId) {
                loading = false;
            }
        }
    }

    date.addEventListener('change', () => refresh(true));

    start.addEventListener('change', () => {
        updateHours(hours.value);
    });

    form.addEventListener('submit', event => {
        if (
            button.disabled ||
            loadedDate !== date.value ||
            !start.value ||
            !hours.value
        ) {
            event.preventDefault();
            refresh(true);
        }
    });

    updateHours(hours.value);

    let boardLoading = false;

    async function refreshBoard() {
        const board = document.querySelector(
            '.board[data-board-date]'
        );

        if (!board || boardLoading) return;

        boardLoading = true;

        try {
            const response = await fetch(
                '/api/booking-options?date=' +
                encodeURIComponent(board.dataset.boardDate),
                { cache: 'no-store' }
            );

            if (!response.ok) return;

            const data = await response.json();

            const valid = new Set(
                data.slots
                    .filter(slot => slot.hours.includes(1))
                    .map(slot => slot.start)
            );

            for (const cell of board.querySelectorAll(
                '.cell[data-board-start]:not(.past)'
            )) {
                if (valid.has(cell.dataset.boardStart)) continue;

                const inactive = document.createElement('span');

                inactive.className = 'cell past';
                inactive.dataset.boardStart = cell.dataset.boardStart;

                inactive.setAttribute('role', 'img');
                inactive.setAttribute(
                    'aria-label',
                    (cell.getAttribute('aria-label') || '')
                        .replace(/: (?:còn .*|Hết chỗ)$/, '') + ': Không còn nhận đặt'
                );

                cell.replaceWith(inactive);
            }

        } catch {
            // Giữ trạng thái gần nhất nếu kết nối tạm thời bị lỗi.
        } finally {
            boardLoading = false;
        }
    }

    refreshBoard();

    setInterval(() => {
        if (!document.hidden) {
            if (!loading) refresh(false);
            refreshBoard();
        }
    }, 5000);

})();
