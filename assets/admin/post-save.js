(function () {
    'use strict';
    const config = window.postSaveConfig;
    const area = document.getElementById('contentArea');
    const form = area.form;
    const fields = form.elements;
    const error = document.getElementById('postError');
    // 只缓存内置编辑字段，不保存 CSRF、插件字段或文件。
    const names = ['title', 'slug', 'category_id', 'status', 'is_page', 'show_in_nav',
        'content', 'excerpt', 'cover', 'revision'];
    const key = ['post-edit', form.action, config.user, fields.namedItem('id').value].join('|');
    let saving = false;
    let done = false;

    function warn(message) {
        error.hidden = false;
        error.querySelector('strong').textContent = message;
    }
    function snapshot() {
        return names.map(function (name) {
            const field = fields.namedItem(name);
            return field.type === 'checkbox' ? field.checked : field.value;
        });
    }
    const initial = snapshot();
    let last = initial;
    function changed(a, b) {
        return a.some(function (value, i) { return value !== b[i]; });
    }
    function backup() {
        if (done) return;
        const values = snapshot();
        if (!changed(values, last)) return;
        last = values;
        try {
            sessionStorage.setItem(key, JSON.stringify(values));
        } catch (_) {
            warn(config.storage);
        }
    }
    try {
        const draft = JSON.parse(sessionStorage.getItem(key));
        if (!config.submitted && Array.isArray(draft) && draft.length === names.length &&
            changed(draft, initial) && window.confirm(config.restore)) {
            names.forEach(function (name, i) {
                const field = fields.namedItem(name);
                if (field.type === 'checkbox') field.checked = draft[i];
                else field.value = draft[i];
            });
            const preview = document.getElementById('coverPreview');
            const cover = fields.namedItem('cover').value;
            if (/^uploads\/[a-z0-9/._-]+$/i.test(cover) && !cover.includes('..')) {
                preview.src = config.base + '/' + cover;
                preview.style.display = 'inline-block';
            } else {
                preview.style.display = 'none';
            }
            if (fields.namedItem('revision').value !== initial[names.indexOf('revision')]) {
                warn(config.conflict);
            }
        }
    } catch (_) {
        warn(config.storage);
    }
    // 包括 layui 和上传回调以脚本修改的字段。
    window.setInterval(backup, 1500);
    document.addEventListener('visibilitychange', backup);
    window.addEventListener('beforeunload', function (event) {
        if (!done && (saving || config.submitted || changed(snapshot(), initial))) {
            backup();
            event.preventDefault();
            event.returnValue = '';
        }
    });
    window.addEventListener('pageshow', function (event) {
        if (event.persisted && done) window.location.reload();
    });

    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (saving || done) return;
        saving = true;
        const controller = new AbortController();
        const timeout = setTimeout(function () { controller.abort(); }, 60000);
        try {
            if (window.cbVditor && document.getElementById('vditor').style.visibility === 'visible') area.value = window.cbVditor.getValue();
            backup();
            const body = new FormData(form);
            body.set('editor_ajax', '1');
            form.inert = true;
            const response = await fetch(form.action, {
                method: 'POST', body: body, redirect: 'error', signal: controller.signal
            });
            const result = await response.json();
            if (response.ok && result.saved === true) {
                done = true;
                try { sessionStorage.removeItem(key); } catch (_) {}
                window.location.assign(config.list);
                return;
            }
            warn(result.message || config.failed);
        } catch (_) {
            warn(config.failed);
        } finally {
            clearTimeout(timeout);
            saving = false;
            form.inert = done;
            if (!done) error.focus();
        }
    });
})();
