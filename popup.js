chrome.runtime.onMessage.addListener((msg) => {
    const output = document.getElementById("output");
    output.textContent = JSON.stringify(msg, null, 2);
  });
  
  document.addEventListener('DOMContentLoaded', function() {
     
    const getInfoBtn = document.getElementById('getInfoBtn');
    const entityInput = document.getElementById('entityLogicalName');
    const fieldInput = document.getElementById('fieldLogicalName');
    const loadingDiv = document.getElementById('loading');
    const resultDiv = document.getElementById('result');
    const errorDiv = document.getElementById('error');
    const errorMessage = document.getElementById('errorMessage');
    const connectionTest = document.getElementById('connectionTest');
    const openCrmBtn = document.getElementById('openCrmBtn');
    const reloadPageBtn = document.getElementById('reloadPageBtn');
    const retryBtn = document.getElementById('retryBtn');
    
    const tabPanes = document.querySelectorAll('.tab-pane');
    const tabBtns = document.querySelectorAll('.tab-btn');
    
    // Connection test result elements
    const activePageResult = document.getElementById('activePageResult');
    const xrmLibraryResult = document.getElementById('xrmLibraryResult');
    const apiConnectionResult = document.getElementById('apiConnectionResult');
    
    // Tab management
    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const tabId = btn.getAttribute('data-tab');
        
        // Remove active class from all buttons
        tabBtns.forEach(b => b.classList.remove('active'));
        // Hide all contents
        tabPanes.forEach(pane => pane.classList.remove('active'));
        
        // Add active class to selected button and show appropriate content
        btn.classList.add('active');
        document.getElementById(tabId).classList.add('active');
      });
    });
    
    // Open Dynamics 365 CRM
    // openCrmBtn.addEventListener('click', function() {
    //   chrome.tabs.create({url: 'https://www.office.com/apps'});
    // });
    
    // // Reload active page
    // reloadPageBtn.addEventListener('click', function() {
    //   chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
    //     if (tabs[0]) {
    //       chrome.tabs.reload(tabs[0].id);
    //     }
    //   });
    // });
    
    // Retry
    retryBtn.addEventListener('click', function() {
      errorDiv.classList.add('hidden');
      checkConnection();
    });
    
    // Check connection on page load
    checkConnection();
    
    getInfoBtn.addEventListener('click', async function() {
      const entityLogicalName = entityInput.value.trim();
      const fieldLogicalName = fieldInput.value.trim();
      
      if (!entityLogicalName || !fieldLogicalName) {
        showError('Please enter entity name and field name');
        return;
      }
      
      // Hide previous results and errors
      resultDiv.classList.add('hidden');
      errorDiv.classList.add('hidden');
      
      // Show loading indicator
      loadingDiv.classList.remove('hidden');
      
      try {
        // Get field information
        const result = await getFieldInfo(entityLogicalName, fieldLogicalName);
        
        // Display results
        displayResults(result);
        
        // Hide loading indicator and show results
        loadingDiv.classList.add('hidden');
        resultDiv.classList.remove('hidden');
      } catch (error) {
        // Hide loading indicator and show error
        loadingDiv.classList.add('hidden');
        showError('Error occurred: ' + error.message);
      }
    });
    
    // Check CRM connection
    async function checkConnection() {
      connectionTest.classList.remove('hidden');
      activePageResult.textContent = 'Checking...';
      activePageResult.className = 'test-result';
      xrmLibraryResult.textContent = 'Checking...';
      xrmLibraryResult.className = 'test-result';
      apiConnectionResult.textContent = 'Checking...';
      apiConnectionResult.className = 'test-result';
      
      try {
        // Check active page
        const [tab] =  await chrome.tabs.query({active: true, currentWindow: true});
        if (!tab || !tab.url || !isCrmUrl(tab.url)) { 
            // ❌ مش Dynamics → اقفل popup 
            window.close(); 
            return; 
          } 
        if (tab && tab.url && isCrmUrl(tab.url)) {



            
          activePageResult.textContent = '✓ Page is correct';
          activePageResult.classList.add('success');
          
          // Check Xrm library
          const xrmCheck = await chrome.scripting.executeScript({
            target: {tabId: tab.id},
            world: "MAIN",   // 👈 Must add this
  
            func: () => {
              return typeof Xrm !== 'undefined' && 
                     typeof Xrm.Utility !== 'undefined' && 
                     typeof Xrm.Utility.getGlobalContext !== 'undefined';
            }
          });
          
          if (xrmCheck[0] && xrmCheck[0].result) {
            xrmLibraryResult.textContent = '✓ Library available';
            xrmLibraryResult.classList.add('success');
            
            // Test API connection
            const apiCheck = await chrome.scripting.executeScript({
              target: {tabId: tab.id},
              world: "MAIN",   // 👈 This is very important
  
              func: async () => {
                try {
                  const clientUrl = Xrm.Utility.getGlobalContext().getClientUrl();
                  const testReq = await fetch(`${clientUrl}/api/data/v9.0/EntityDefinitions`, {
                    headers: { 
                      "OData-MaxVersion": "4.0", 
                      "OData-Version": "4.0", 
                      "Accept": "application/json",
                      "Content-Type": "application/json;charset=utf-8"
                    },
                    credentials: "include"   // 👈 Also this to get cookies
  
                  });
                  return testReq.ok;
                } catch (error) {
                  console.error("API test failed:", error);
                  return false;
                }
              }
            });
            
            if (apiCheck[0] && apiCheck[0].result) {
              apiConnectionResult.textContent = '✓ Connection successful';
              apiConnectionResult.classList.add('success');
              getInfoBtn.disabled = false;
            } else {
              apiConnectionResult.textContent = '✗ API connection failed';
              apiConnectionResult.classList.add('failure');
              getInfoBtn.disabled = true;
              showError('Failed to connect to API. Make sure you are logged into CRM and have the necessary permissions.');
            }
          } else {
            xrmLibraryResult.textContent = '✗ Library not available';
            xrmLibraryResult.classList.add('failure');
            apiConnectionResult.textContent = '✗ Cannot test without library';
            apiConnectionResult.classList.add('failure');
            getInfoBtn.disabled = true;
            showError('Xrm library is not available. Make sure you are on a correct Dynamics 365 CRM page.');
          }
        } else {
          activePageResult.textContent = '✗ Not a correct CRM page';
          activePageResult.classList.add('failure');
          xrmLibraryResult.textContent = '✗ Cannot test';
          xrmLibraryResult.classList.add('failure');
          apiConnectionResult.textContent = '✗ Cannot test';
          apiConnectionResult.classList.add('failure');
          getInfoBtn.disabled = true;
          showError('You are not on a Dynamics 365 CRM page. Please open CRM first and try again.');
        }
      } catch (error) {
        activePageResult.textContent = '✗ Check error';
        activePageResult.classList.add('failure');
        xrmLibraryResult.textContent = '✗ Cannot test';
        xrmLibraryResult.classList.add('failure');
        apiConnectionResult.textContent = '✗ Cannot test';
        apiConnectionResult.classList.add('failure');
        getInfoBtn.disabled = true;
        showError('Error occurred during connection check: ' + error.message);
      }
    }
    
    // Check if URL is a CRM link
    function isCrmUrl(url) {
      try {
        const urlObj = new URL(url);
        return urlObj.hostname.includes('.crm.dynamics.com') || 
               urlObj.hostname.includes('.dynamics.com') ||
               urlObj.search.includes('area=nav') ||
               urlObj.pathname.includes('main.aspx');
      } catch (e) {
        return false;
      }
    }
    
    async function getFieldInfo(entityLogicalName, fieldLogicalName) {
      try {
        // In the extension environment, we need to inject this code into the active page
        const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
        
        // First, inject helper function to extract JavaScript functions
        await chrome.scripting.executeScript({
          target: {tabId: tab.id},
          world: "MAIN",   // 👈 This is very important
  
          func: function() {
            window.extractJsFunctions = function(formXml, fieldLogicalName) {
              let functions = [];
              try {
                const parser = new DOMParser();
                const xmlDoc = parser.parseFromString(formXml, "text/xml");
  
                const allNodes = xmlDoc.getElementsByTagName("*");
                for (let node of allNodes) {
                    if (node.tagName.toLowerCase() === "event") {
                        const eventName = node.getAttribute("name");
                        const attrib = node.getAttribute("attribute");
                        const ctrl = node.getAttribute("control");
  
                        // Filter: Must be the same field
                          // Filter: Must be the same field
                        if (attrib?.toLowerCase() !== fieldLogicalName.toLowerCase() && 
                            ctrl?.toLowerCase() !== fieldLogicalName.toLowerCase()) {
                                continue;
                       }
  
                        for (let h of node.getElementsByTagName("*")) {
                            if (h.tagName.toLowerCase() === "handler") {
                                const functionName = h.getAttribute("functionName");
                                const libraryName = h.getAttribute("libraryName");
                                if (functionName && libraryName) {
                                    functions.push({ 
                                        eventName, 
                                        functionName, 
                                        libraryName, 
                                        attribute: attrib || ctrl 
                                    });
                                }
                            }
                        }
                    }
                }
              } catch (e) {
                console.error("Error extracting JS functions:", e);
              }
              return functions;
            };
          }
        });
        
        // Now execute the main function
        const result = await chrome.scripting.executeScript({
          target: {tabId: tab.id},
          world: "MAIN",   // 👈 This is very important
  
          func: async (entity, field) => {
            try {
              // This function will be executed in the page context
              const clientUrl = Xrm.Utility.getGlobalContext().getClientUrl();
  
              // 1. Retrieve field metadata
              const fieldMetadataReq = await fetch(`${clientUrl}/api/data/v9.0/EntityDefinitions(LogicalName='${entity}')/Attributes(LogicalName='${field}')?$select=MetadataId,LogicalName,SchemaName,RequiredLevel,IsSecured,AttributeType`, {
                  headers: { 
                    "OData-MaxVersion": "4.0", 
                    "OData-Version": "4.0", 
                    "Accept": "application/json",
                    "Content-Type": "application/json;charset=utf-8"
                  },
                  credentials: "include" 
              });
              
              if (!fieldMetadataReq.ok) {
                throw new Error(`Failed to fetch metadata: ${fieldMetadataReq.status} ${fieldMetadataReq.statusText}`);
              }
              
              const fieldMetadata = await fieldMetadataReq.json();
              
              // 2. Retrieve Business Rules targeting this field
              const businessRulesReq = await fetch(`${clientUrl}/api/data/v9.0/workflows?$select=workflowid,name,primaryentity&$filter=category eq 2 and primaryentity eq '${entity}'`, { 
                  headers: { 
                      "OData-MaxVersion": "4.0", 
                      "OData-Version": "4.0", 
                      "Accept": "application/json",
                      "Content-Type": "application/json;charset=utf-8"
                  } ,
                  credentials: "include" 
              });
              
              if (!businessRulesReq.ok) {
                console.warn(`Failed to fetch business rules: ${businessRulesReq.status} ${businessRulesReq.statusText}`);
                // Don't throw error here as business rules may not be available to everyone
              }
              
              const businessRules = await businessRulesReq.json();
              
              // Retrieve field dependencies
              let dependencies = {value: []};
              try {
                const dependenciesReq = await fetch(
                    `${clientUrl}/api/data/v9.0/dependencies?$select=dependencyid,requiredcomponentobjectid,requiredcomponenttype,dependentcomponentobjectid,dependentcomponenttype&$filter=requiredcomponenttype eq 2 and requiredcomponentobjectid eq ${fieldMetadata.MetadataId}`, 
                    { 
                      headers: { 
                        "OData-MaxVersion": "4.0", 
                        "OData-Version": "4.0", 
                        "Accept": "application/json",
                        "Content-Type": "application/json;charset=utf-8"
                      } ,
                      credentials: "include" 
                    }
                );
                
                if (dependenciesReq.ok) {
                  dependencies = await dependenciesReq.json();
                }
              } catch (e) {
                console.warn("Failed to fetch dependencies:", e);
              }
              
              // Link dependencies to business rules
              const deps = Array.isArray(dependencies.value) ? dependencies.value : [];
              const relatedRules = Array.isArray(businessRules.value)
                  ? businessRules.value.filter(rule =>
                      deps.some(dep => dep.dependentcomponentobjectid === rule.workflowid)
                  )
                  : [];
  

                  // 2. Retrieve workflows (category != 2, i.e. real workflows)
        
                const workflowsReq = await fetch(
                    `${clientUrl}/api/data/v9.0/workflows?$select=workflowid,name,category,primaryentity&$filter=primaryentity eq '${entity}' and (category eq 0 or category eq 1 or category eq 3)`,
                    {
                        headers: {
                            "OData-MaxVersion": "4.0",
                            "OData-Version": "4.0",
                            Accept: "application/json",
                        },
                    }
                );

                const workflows = await workflowsReq.json();

                // Retrieve dependencies for this field (requiredcomponenttype = 2 → Attribute)
                const dependenciesWorkflowReq = await fetch(
                    `${clientUrl}/api/data/v9.0/dependencies?$select=dependencyid,requiredcomponentobjectid,requiredcomponenttype,dependentcomponentobjectid,dependentcomponenttype&$filter=requiredcomponentobjectid eq ${fieldMetadata.MetadataId}`,
                    {
                        headers: {
                            "OData-MaxVersion": "4.0",
                            "OData-Version": "4.0",
                            Accept: "application/json",
                        },
                    }
                );

                const dependenciesWorkflow = await dependenciesWorkflowReq.json();
                const depsWorkflow = Array.isArray(dependenciesWorkflow.value) ? dependenciesWorkflow.value : [];

                // Link dependencies to workflows
                const relatedWorkflows = Array.isArray(workflows.value)
                    ? workflows.value.filter(wf =>
                        depsWorkflow.some(dep => dep.dependentcomponentobjectid === wf.workflowid)
                    )
                    : [];

                console.log("🔹 Workflows triggered by field:", relatedWorkflows);

               // return relatedWorkflows;
            
              // 3. Retrieve Field Security Profiles (only if IsSecured = true) 
              let fieldSecurityProfiles = [];
              if (fieldMetadata.IsSecured) {
                  try {
                    const fspReq = await fetch(
                        `${clientUrl}/api/data/v9.0/fieldpermissions?$select=cancreate,canread,canupdate&$expand=fieldsecurityprofileid($select=name)&$filter=attributelogicalname eq '${field}' and entityname eq '${entity}'`,
                        {
                            headers: {
                                "OData-MaxVersion": "4.0",
                                "OData-Version": "4.0",
                                "Accept": "application/json",
                                "Content-Type": "application/json;charset=utf-8"
                            },
                            credentials: "include" 
                        }
                    );
                    
                    if (fspReq.ok) {
                      const fsp = await fspReq.json();
                      fieldSecurityProfiles = fsp.value.map(fp => ({
                          canCreate: fp.cancreate,
                          canRead: fp.canread,
                          canUpdate: fp.canupdate,
                          profileName: fp.fieldsecurityprofileid ? fp.fieldsecurityprofileid.name : null
                      }));
                    }
                  } catch (e) {
                    console.warn("Failed to fetch field security profiles:", e);
                  }
              }
              
              // 4. Retrieve Form Scripts (JS Libraries + Functions)
              let scriptsFound = [];
              try {
                const formReq = await fetch(`${clientUrl}/api/data/v9.0/systemforms?$select=name,formid,formxml&$filter=objecttypecode eq '${entity}'`, {
                    headers: { 
                      "OData-MaxVersion": "4.0", 
                      "OData-Version": "4.0", 
                      "Accept": "application/json",
                      "Content-Type": "application/json;charset=utf-8"
                    },
                    credentials: "include" 
                });
                
                if (formReq.ok) {
                  const forms = await formReq.json();
                  
                  if (forms && Array.isArray(forms.value)) {
                      for (const form of forms.value) {
                          if (form.formxml && form.formxml.includes(field)) {
                              const jsFunctions = window.extractJsFunctions(form.formxml, field);
                              scriptsFound.push({
                                  formName: form.name,
                                  formId: form.formid,
                                  jsFunctions: jsFunctions
                              });
                          }
                      }
                  }
                }
              } catch (e) {
                console.warn("Failed to fetch forms:", e);
              }
  console.log(scriptsFound);

// 5. Retrieve SDK 
let SDKResult = [];

// 1. جلب sdkmessageprocessingsteps للفيلد + الكيان المحدد
const req = await fetch(
    Xrm.Utility.getGlobalContext().getClientUrl() +
    `/api/data/v9.1/sdkmessageprocessingsteps?$select=sdkmessageprocessingstepid,name,_sdkmessageid_value,filteringattributes&$expand=plugintypeid($select=typename,pluginassemblyid;$expand=pluginassemblyid($select=name)),sdkmessagefilterid($select=primaryobjecttypecode)&$filter=(filteringattributes eq '${field}' and sdkmessagefilterid/primaryobjecttypecode eq '${entity}')`,
    {
        headers: {
            "Accept": "application/json",
            "Prefer": "odata.include-annotations=*"
        }
    }
);

const data = await req.json();

if (Array.isArray(data.value) && data.value.length > 0) {
    const assemblies = data.value.map(s => {
        // التأكد من وجود FormattedValue وإلا نرجع الاسم الافتراضي
        const sdkMessageName =
            s["_sdkmessageid_value@OData.Community.Display.V1.FormattedValue"] ||
            s["_sdkmessageid_value"] || // لو FormattedValue مفقود
            "Unknown";

        return {
            stepId: s.sdkmessageprocessingstepid,
            stepName: s.name,
            filteringAttributes: s.filteringattributes,
            entity: s.sdkmessagefilterid?.primaryobjecttypecode || "Unknown",
            pluginType: s.plugintypeid?.typename || "Unknown",
            assemblyName: s.plugintypeid?.pluginassemblyid?.name || "Unknown",
            sdkMessageName
        };
    });

    SDKResult.push({
        fieldName: field,
        entity: entity,
        assemblies
    });
} else {
    SDKResult.push({
        fieldName: field,
        entity: entity,
        assemblies: []
    });
}



console.log(SDKResult);



console.log("🔹 SDK Messages + Assemblies:", SDKResult);


console.log()
              // Final result
              return {
                  fieldMetadata,
                  businessRules: relatedRules,
                  fieldSecurityProfiles,
                  jsFunctions: scriptsFound,
                  SDKResult:SDKResult,
                  relatedWorkflows
              };
  
            } catch (error) {
              console.error("Error in getFieldInfo:", error);
              throw error;
            }
          },
          args: [entityLogicalName, fieldLogicalName]
        });
        
        if (result && result[0] && result[0].result) {
          return result[0].result;
        } else if (result && result[0] && result[0].error) {
          throw new Error(result[0].error.message);
        } else {
          throw new Error('Failed to get information from the page. Make sure you are on a correct Dynamics 365 CRM page and have the necessary permissions.');
        }
      } catch (error) {
        throw new Error(error.message);
      }
    }
    
    function displayResults(data) {
      // Display metadata
      document.getElementById('metadataContent').textContent = JSON.stringify(data.fieldMetadata, null, 2);
      
      // Display business rules
      const businessRulesContent = document.getElementById('businessRulesContent');
      if (data.businessRules && data.businessRules.length > 0) {
        let html = '';
        data.businessRules.forEach(rule => {
          html += `
            <div class="card">
              <h4>${rule.name}</h4>
              <p><strong>ID:</strong> ${rule.workflowid}</p>
              <p><strong>Primary Entity:</strong> ${rule.primaryentity}</p>
            </div>
          `;
        });
        businessRulesContent.innerHTML = html;
      } else {
        businessRulesContent.innerHTML = '<p>No business rules associated with this field</p>';
      }
       // Display Workflows
       const workflowsContent = document.getElementById('workflowsContent');

       if (data.relatedWorkflows && data.relatedWorkflows.length > 0) {
         let html = '';
         data.relatedWorkflows.forEach(rule => {
           html += `
             <div class="card">
               <h4>${rule.name}</h4>
               <p><strong>ID:</strong> ${rule.workflowid}</p>
               <p><strong>Primary Entity:</strong> ${rule.primaryentity}</p>
             </div>
           `;
         });
         workflowsContent.innerHTML = html;
       } else {
         workflowsContent.innerHTML = '<p>No related workflows associated with this field</p>';
       }
       
      // Display security settings
      const securityContent = document.getElementById('securityContent');
      if (data.fieldSecurityProfiles && data.fieldSecurityProfiles.length > 0) {
        let html = '';
        data.fieldSecurityProfiles.forEach(profile => {
          html += `
            <div class="card">
              <h4>${profile.profileName || 'Unknown'}</h4>
              <p><strong>Can Read:</strong> ${profile.canRead ? 'Yes' : 'No'}</p>
              <p><strong>Can Update:</strong> ${profile.canUpdate ? 'Yes' : 'No'}</p>
              <p><strong>Can Create:</strong> ${profile.canCreate ? 'Yes' : 'No'}</p>
            </div>
          `;
        });
        securityContent.innerHTML = html;
      } else {
        securityContent.innerHTML = '<p>No security settings for this field or field is not secured</p>';
      }
      
      // Display scripts
      const scriptsContent = document.getElementById('scriptsContent');
      if (data.jsFunctions && data.jsFunctions.length > 0) {
        let html = '';
        data.jsFunctions.forEach(form => {
          html += `
            <div class="card">
              <h4>${form.formName}</h4>
              <p><strong>Form ID:</strong> ${form.formId}</p>
          `;
          
          if (form.jsFunctions && form.jsFunctions.length > 0) {
            html += `<p><strong>Associated Functions:</strong></p><ul>`;
            form.jsFunctions.forEach(func => {
              html += `
                <li>
                  <strong>Event:</strong> ${func.eventName}<br>
                  <strong>Function:</strong> ${func.functionName}<br>
                  <strong>Library:</strong> ${func.libraryName}
                </li>
              `;
            });
            html += `</ul>`;
          } else {
            html += `<p>No functions associated with this field in this form</p>`;
          }
          
          html += `</div>`;
        });
        scriptsContent.innerHTML = html;
      } else {
        scriptsContent.innerHTML = '<p>No scripts associated with this field</p>';
      }
    
    
     
       // Display SDK information
       const sdkContent = document.getElementById('SDKContent'); 
       console.log("1");
           if (data.SDKResult && data.SDKResult.length > 0) { 
               let html = ''; 
               data.SDKResult.forEach(sdkItem => { 
                   html += ` 
                   <div class="card"> 
                       <h4>Field: ${sdkItem.fieldName || 'Unknown'}</h4> 
                       <p><strong>Entity:</strong> ${sdkItem.entity || 'Unknown'}</p> 
                        
                       <h5>Related Processing Steps:</h5> 
                   `; 
       console.log("2");
            
                   if (sdkItem.assemblies && sdkItem.assemblies.length > 0) { 
                       html += `<div class="steps-list">`; 
                       sdkItem.assemblies.forEach(assembly => { 
                           html += ` 
                           <div class="step-card"> 
                               <p><strong>Step ID:</strong> ${assembly.stepId || 'N/A'}</p> 
                               <p><strong>Step Message:</strong> ${assembly.sdkMessageName || 'N/A'}</p> 
                               <p><strong>Filtering Attributes:</strong> ${assembly.filteringAttributes || 'N/A'}</p> 
                               <p><strong>Plugin Type:</strong> ${assembly.pluginType || 'N/A'}</p> 
                               <p><strong>Assembly Name:</strong> ${assembly.assemblyName || 'N/A'}</p> 
                           </div> 
                            <br/>
                           `; 
                       }); 
                       html += `</div>`; 
                   } else { 
                       html += `<p>No processing steps found for this field</p>`; 
                   } 
            
                   html += `</div>`; 
               }); 
       console.log("3");
            
               sdkContent.innerHTML = html; 
           } else { 
               sdkContent.innerHTML = '<p>No SDK processing steps found for this field</p>'; 
           } 
       
       
    
   
    }
    function showError(message) {
      errorMessage.textContent = message;
      errorDiv.classList.remove('hidden');
    }
  });