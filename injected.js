(function() {
    try {
      const formContext = Xrm.Page;
      const entityName = formContext.data.entity.getEntityName();
      const id = formContext.data.entity.getId();
  
      window.postMessage({
        type: "FROM_PAGE",
        payload: { entityName, id }
      }, "*");
    } catch (e) {
      window.postMessage({
        type: "FROM_PAGE",
        payload: { error: e.message }
      }, "*");
    }
  })();
  