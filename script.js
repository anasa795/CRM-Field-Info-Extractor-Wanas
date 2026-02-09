(function () {
  // Helpers
  async function safeFetch(url, headers = {}) {
    const res = await fetch(url, {
      headers: {
        "Accept": "application/json",
        "OData-Version": "4.0",
        "OData-MaxVersion": "4.0",
        ...headers
      },
      credentials: "include"
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status} ${res.statusText} - ${t}`);
    }
    return res.json();
  }

  function extractJsFunctions(formXml, fieldLogicalName) {
    const list = [];
    try {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(formXml, "text/xml");
      const all = xmlDoc.getElementsByTagName("*");
      for (let node of all) {
        if (node.tagName.toLowerCase() !== "event") continue;
        const eventName = node.getAttribute("name");
        const attrib = node.getAttribute("attribute");
        const ctrl = node.getAttribute("control");
        const matches =
          (attrib && attrib.toLowerCase() === fieldLogicalName.toLowerCase()) ||
          (ctrl && ctrl.toLowerCase() === fieldLogicalName.toLowerCase());
        if (!matches) continue;

        const handlers = node.getElementsByTagName("*");
        for (let h of handlers) {
          if (h.tagName.toLowerCase() === "handler") {
            const functionName = h.getAttribute("functionName");
            const libraryName = h.getAttribute("libraryName");
            if (functionName && libraryName) {
              list.push({
                eventName,
                functionName,
                libraryName,
                attribute: attrib || ctrl
              });
            }
          }
        }
      }
    } catch { /* ignore parse errors */ }
    return list;
  }

  function renderDashboard(result) {
    const brRows = (result.businessRules || [])
      .map(r => `<tr><td>${r.name}</td><td>${r.workflowid}</td></tr>`).join("") || "<tr><td colspan='2'>—</td></tr>";

    const fspRows = (result.fieldSecurityProfiles || [])
      .map(p => `<tr><td>${p.profileName || "—"}</td><td>${p.canRead}</td><td>${p.canCreate}</td><td>${p.canUpdate}</td></tr>`)
      .join("") || "<tr><td colspan='4'>—</td></tr>";

    const jsBlocks = (result.jsFunctions || []).map(f => `
      <div class="card">
        <div class="card-title">Form: ${f.formName}</div>
        <table>
          <thead><tr><th>Event</th><th>Function</th><th>Library</th></tr></thead>
          <tbody>
            ${f.jsFunctions.map(fn => `<tr><td>${fn.eventName}</td><td>${fn.functionName}</td><td>${fn.libraryName}</td></tr>`).join("") || `<tr><td colspan="3">—</td></tr>`}
          </tbody>
        </table>
      </div>
    `).join("") || "<div class='muted'>No JS handlers found on forms for this field.</div>";

    const md = result.fieldMetadata || {};

    return `
    <style>
      .fi-wrap{font-family:Inter,Segoe UI,Arial,sans-serif;max-width:860px}
      .hdr{display:flex;gap:.5rem;align-items:center}
      .pill{background:#eef5ff;border:1px solid #cfe1ff;padding:2px 8px;border-radius:999px;font-size:12px}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      .card{border:1px solid #eee;border-radius:12px;padding:12px;margin:10px 0}
      .card-title{font-weight:600;margin-bottom:8px}
      table{width:100%;border-collapse:collapse}
      th,td{border-bottom:1px solid #eee;padding:6px 8px;text-align:left;font-size:13px}
      pre{background:#0f172a;color:#e2e8f0;padding:12px;border-radius:8px;overflow:auto;font-size:12px}
      .muted{color:#666;font-size:13px}
      .kvs{display:grid;grid-template-columns:160px 1fr;gap:6px;font-size:13px}
      .kvs div{padding:6px 8px;border-bottom:1px dashed #eee}
      .k{color:#555}
      .v{font-weight:600}
    </style>
    <div class="fi-wrap">
      <div class="hdr">
        <h3 style="margin:6px 0;">📌 ${result.entity}.${result.field}</h3>
        <span class="pill">Field Inspector</span>
      </div>

      <div class="card">
        <div class="card-title">Field Metadata</div>
        <div class="kvs">
          <div class="k">LogicalName</div><div class="v">${md.LogicalName ?? "—"}</div>
          <div class="k">SchemaName</div><div class="v">${md.SchemaName ?? "—"}</div>
          <div class="k">AttributeType</div><div class="v">${md.AttributeType ?? "—"}</div>
          <div class="k">RequiredLevel</div><div class="v">${md.RequiredLevel?.Value ?? "—"}</div>
          <div class="k">IsSecured</div><div class="v">${md.IsSecured ?? "—"}</div>
          <div class="k">MetadataId</div><div class="v">${md.MetadataId ?? "—"}</div>
        </div>
      </div>

      <div class="grid">
        <div class="card">
          <div class="card-title">Business Rules (using this field)</div>
          <table>
            <thead><tr><th>Name</th><th>ID</th></tr></thead>
            <tbody>${brRows}</tbody>
          </table>
        </div>

        <div class="card">
          <div class="card-title">Field Security Profiles</div>
          <table>
            <thead><tr><th>Profile</th><th>Read</th><th>Create</th><th>Update</th></tr></thead>
            <tbody>${fspRows}</tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Form JavaScript Handlers</div>
        ${jsBlocks}
      </div>

      <div class="card">
        <div class="card-title">Raw JSON</div>
        <pre>${JSON.stringify(result, null, 2)}</pre>
      </div>
    </div>`;
  }

  // الوظيفة الأساسية
  async function getFieldInfo(entityLogicalName, fieldLogicalName) {
    try {
      if (typeof Xrm === "undefined" || !Xrm.Utility?.getGlobalContext) {
        window.postMessage({ type: "FIELD_INFO_RESULT", error: "Xrm is not defined. افتح صفحة فورم في Dynamics ثم أعد المحاولة." }, "*");
        return;
      }

      const clientUrl = Xrm.Utility.getGlobalContext().getClientUrl();

      // 1) Field Metadata
      const fieldMeta = await safeFetch(
        `${clientUrl}/api/data/v9.0/EntityDefinitions(LogicalName='${entityLogicalName}')/Attributes(LogicalName='${fieldLogicalName}')?$select=MetadataId,LogicalName,SchemaName,RequiredLevel,IsSecured,AttributeType`
      );

      // 2) Business Rules (category=2) **اللي معتمدة على الفيلد ده** عبر dependencies
      const brs = await safeFetch(
        `${clientUrl}/api/data/v9.0/workflows?$select=workflowid,name,primaryentity&$filter=category eq 2 and primaryentity eq '${entityLogicalName}'`
      );

      // requiredcomponenttype=2 (Attribute) & requiredcomponentobjectid=MetadataId للفيلد
      const deps = await safeFetch(
        `${clientUrl}/api/data/v9.0/dependencies?$select=dependencyid,requiredcomponentobjectid,requiredcomponenttype,dependentcomponentobjectid,dependentcomponenttype&$filter=requiredcomponenttype eq 2 and requiredcomponentobjectid eq ${fieldMeta.MetadataId}`
      );

      const depsArr = Array.isArray(deps.value) ? deps.value : [];
      const relatedRules = Array.isArray(brs.value)
        ? brs.value.filter(rule => depsArr.some(d => d.dependentcomponentobjectid === rule.workflowid))
        : [];

      // 3) Field Security Profiles (لو الفيلد مؤمن)
      let fieldSecurityProfiles = [];
      if (fieldMeta.IsSecured) {
        const fsp = await safeFetch(
          `${clientUrl}/api/data/v9.0/fieldpermissions?$select=cancreate,canread,canupdate&$expand=fieldsecurityprofileid($select=name)&$filter=attributelogicalname eq '${fieldLogicalName}' and entityname eq '${entityLogicalName}'`
        );
        fieldSecurityProfiles = (fsp.value || []).map(fp => ({
          canCreate: fp.cancreate,
          canRead: fp.canread,
          canUpdate: fp.canupdate,
          profileName: fp.fieldsecurityprofileid ? fp.fieldsecurityprofileid.name : null
        }));
      }

      // 4) Form Scripts المرتبطة بالفيلد
      const forms = await safeFetch(
        `${clientUrl}/api/data/v9.0/systemforms?$select=name,formid,formxml&$filter=objecttypecode eq '${entityLogicalName}'`
      );
      const scriptsFound = [];
      if (forms && Array.isArray(forms.value)) {
        for (const f of forms.value) {
          if (f.formxml && f.formxml.indexOf(fieldLogicalName) !== -1) {
            scriptsFound.push({
              formName: f.name,
              formId: f.formid,
              jsFunctions: extractJsFunctions(f.formxml, fieldLogicalName)
            });
          }
        }
      }

      const result = {
        entity: entityLogicalName,
        field: fieldLogicalName,
        fieldMetadata: fieldMeta,
        businessRules: relatedRules,
        fieldSecurityProfiles,
        jsFunctions: scriptsFound
      };

      window.postMessage({
        type: "FIELD_INFO_RESULT",
        html: renderDashboard(result),
        data: result
      }, "*");

    } catch (e) {
      window.postMessage({ type: "FIELD_INFO_RESULT", error: e.message }, "*");
    }
  }

  // اسمع طلبات من content.js لتشغيل الفحص
  window.addEventListener("message", (ev) => {
    if (!ev.data || ev.source !== window) return;
    if (ev.data.type === "RUN_FIELD_INFO") {
      const { entity, field } = ev.data;
      getFieldInfo(entity, field);
    }
  });

  console.log("🚀 script.js injected (CRM page context) ready");
})();
