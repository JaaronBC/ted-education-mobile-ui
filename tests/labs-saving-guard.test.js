/* global jest, test, expect */
jest.mock('../src/i18n/LanguageContext',()=>({useLanguage:()=>({language:'en',t:v=>v,tr:v=>v})}));
jest.mock('../src/contexts/AccessibilityContext',()=>({useAccessibility:()=>({fontScale:1,highContrast:false,reduceMotion:false})}));
jest.mock('../src/features/health/storage/HealthWorkspace',()=>({useHealthCollection:()=>[[],mockSave],useHealthWorkspace:()=>({busy:false,getToken:async()=> 'synthetic'})}));
jest.mock('../src/features/health/components/labs/lab-review-modal',()=>({__esModule:true,default:props=>{mockModal=props;return null;}}));
jest.mock('../src/features/health/components/labs/lab-pdf-upload',()=>({__esModule:true,default:()=>null}));
const React=require('react');
const {render,fireEvent,act,waitFor}=require('@testing-library/react-native');
const Labs=require('../src/app/health/labs').default;
let mockModal;
const mockSave=jest.fn();
test('two save calls before the pending write resolves only commit once',async()=>{
  let resolve, pending;
  mockSave.mockImplementation(()=>new Promise(r=>{resolve=r;}));
  const view=await render(React.createElement(Labs));
  await fireEvent.press(view.getByText('Enter lab results manually'));
  expect(mockModal).toBeDefined();
  const report={id:'synthetic-report',pdfFileName:'manual',collectedAt:'2026-12-10',measurements:{tsh:{value:1,unit:'mIU/L'},freeT4:null,freeT3:null,trab:null,tsi:null,tpo:null,selenium:null}};
  const handler=mockModal.onSave;
  await act(async()=>{pending=handler(report); await handler(report);});
  expect(mockSave).toHaveBeenCalledTimes(1);
  await act(async()=>{resolve(true);await pending;});
  await waitFor(()=>expect(view.getByText('No lab reports recorded yet.')).toBeTruthy());
});
