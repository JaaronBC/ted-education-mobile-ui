// Synthetic fixtures for screen interaction tests. Production always uses deviceHealth.
module.exports = function createTestWorkspace(seed) {
  const React = require('react');
  const Context = React.createContext(null);
  const { emptyHealth } = require('../../src/features/health/storage/healthRepository');
  function HealthWorkspace({children}) {
    const [data, setData] = React.useState(() => ({...emptyHealth(), ...seed()}));
    const current = React.useRef(data);
    async function update(change) {
      const next = change(current.current);
      current.current = next;
      setData(next);
      return true;
    }
    return React.createElement(Context.Provider,{value:{data,update,busy:false,getToken:async()=> 'synthetic-token'}},children);
  }
  function useHealthWorkspace() {
    const value = React.useContext(Context);
    if(!value) throw Error('Missing test health workspace');
    return value;
  }
  function useHealthCollection(key) {
    const {data,update} = useHealthWorkspace();
    return [data[key],change=>update(old=>({...old,[key]:change(old[key])}))];
  }
  return {HealthWorkspace,useHealthWorkspace,useHealthCollection};
};
