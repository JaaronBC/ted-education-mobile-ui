/* global jest, describe, test, expect, beforeEach */
const mockData = new Map();
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device',
  isAvailableAsync: jest.fn(async () => true),
  getItemAsync: jest.fn(async key => mockData.get(key) ?? null),
  setItemAsync: jest.fn(async (key, value) => { mockData.set(key, value); }),
  deleteItemAsync: jest.fn(async key => { mockData.delete(key); }),
}));
const secure = require('expo-secure-store');
const { readProtected, writeProtected, clearProtected } = require('../src/features/track/secureTrackStore');
const { ResultStorage, isResult } = require('../src/features/track/resultstorage');
const { validDraft, makeResult } = require('../src/features/track/assessmentModel');
const owner = 'owner-edge';
const base = 'ted.track.v3.' + Array.from(owner).map(c => c.codePointAt(0).toString(16).padStart(6, '0')).join('');
const q = [{component:'Pain',question:'Pain?',options:['Yes','No'],value:'Yes'}];
const date = '2026-12-01T00:00:00.000Z';
const draft = {version:1,choices:['Yes'],index:0,reviewing:true};
const cas = makeResult('cas',q,['Yes'],'cas-1',date);
const symptom = makeResult('symptom',q,['No'],'symptom-1',date);
function putRaw(value) {
  mockData.set(base+'.active','a');
  mockData.set(base+'.a.count','1');
  mockData.set(base+'.a.0',value);
}
beforeEach(() => {
  mockData.clear();
  secure.isAvailableAsync.mockReset().mockResolvedValue(true);
  secure.getItemAsync.mockReset().mockImplementation(async key => mockData.get(key) ?? null);
  secure.setItemAsync.mockReset().mockImplementation(async (key,value) => { mockData.set(key,value); });
  secure.deleteItemAsync.mockReset().mockImplementation(async key => { mockData.delete(key); });
});
describe('assessment validation edge cases', () => {
  test.each([null, undefined, 'draft', 3, {...draft,version:2}, {...draft,choices:[]}, {...draft,choices:['Maybe']}, {...draft,index:'0'}, {...draft,index:0.5}, {...draft,index:-1}, {...draft,index:1}, {...draft,reviewing:'yes'}, {...draft,choices:[null]}].map(value => [value]))('rejects invalid draft %#', value => {
    expect(validDraft(value,q)).toBe(false);
  });
  test('allows unfinished drafts but not incomplete submissions', () => {
    expect(validDraft({...draft,choices:[null],reviewing:false},q)).toBe(true);
    expect(validDraft(draft,q)).toBe(true);
    expect(() => makeResult('cas',q,[],'id',date)).toThrow('Answer every question');
    expect(() => makeResult('cas',q,['Maybe'],'id',date)).toThrow('Answer every question');
    expect(symptom).not.toHaveProperty('score');
    expect(symptom.answers[0]).not.toHaveProperty('points');
    expect(isResult(symptom,'symptom')).toBe(true);
    expect(isResult({...symptom,score:0},'symptom')).toBe(false);
  });
  test.each([null, [], {}, {...cas,type:'symptom'}, {...cas,version:2}, {...cas,id:''}, {...cas,id:4}, {...cas,date:4}, {...cas,date:'invalid'}, {...cas,answers:null}, {...cas,answers:[]}, {...cas,answers:[null]}, {...cas,answers:[{...cas.answers[0],component:4}]}, {...cas,answers:[{...cas.answers[0],question:4}]}, {...cas,answers:[{...cas.answers[0],answer:4}]}, {...cas,answers:[{...cas.answers[0],points:undefined}]}, {...cas,answers:[{...cas.answers[0],points:2}]}, {...cas,score:'1'}, {...cas,score:0.5}, {...cas,score:-1}, {...cas,score:0}].map(value => [value]))('rejects malformed CAS result %#', value => {
    expect(isResult(value,'cas')).toBe(false);
  });
  test('rejects unsupported assessment type', () => expect(isResult(cas,'unknown')).toBe(false));
});
describe('protected storage failures and recovery', () => {
  test('rejects missing owner at both storage boundaries', async () => {
    await expect(readProtected(' ')).rejects.toThrow('Sign in');
    await expect(readProtected(null)).rejects.toThrow('Sign in');
    await expect(ResultStorage.getAll('')).rejects.toThrow('Sign in');
    await expect(ResultStorage.getAll(null)).rejects.toThrow('Sign in');
    expect(secure.setItemAsync).not.toHaveBeenCalled();
  });
  test('fails closed if protected native storage is unavailable', async () => {
    secure.isAvailableAsync.mockResolvedValue(false);
    await expect(readProtected(owner)).rejects.toThrow('unavailable');
    await expect(writeProtected(owner,cas)).rejects.toThrow('unavailable');
    await expect(clearProtected(owner)).rejects.toThrow('unavailable');
    expect(secure.getItemAsync).not.toHaveBeenCalled();
  });
  test.each(['0','257','1.5','01','NaN'])('rejects invalid chunk count %s', async n => {
    mockData.set(base+'.active','a'); mockData.set(base+'.a.count',n);
    await expect(readProtected(owner)).rejects.toThrow('metadata is invalid');
  });
  test('rejects invalid pointer, missing metadata, missing payload and invalid JSON', async () => {
    mockData.set(base+'.active','x');
    await expect(readProtected(owner)).rejects.toThrow('metadata is invalid');
    mockData.set(base+'.active','a');
    await expect(readProtected(owner)).rejects.toThrow('incomplete');
    mockData.set(base+'.a.count','1');
    await expect(readProtected(owner)).rejects.toThrow('incomplete');
    mockData.set(base+'.a.0','{broken');
    await expect(readProtected(owner)).rejects.toThrow('could not be read');
  });
  test('round trips Unicode through multiple chunks and refuses oversized writes', async () => {
    const value = {text:'中文🌏'.repeat(250)};
    await writeProtected(owner,value);
    expect(Number(mockData.get(base+'.a.count'))).toBeGreaterThan(1);
    expect(await readProtected(owner)).toEqual(value);
    await expect(writeProtected(owner,'x'.repeat(1500*256))).rejects.toThrow('storage is full');
    expect(await readProtected(owner)).toEqual(value);
  });
  test('ordinary save remains committed when stale copy cleanup fails', async () => {
    await writeProtected(owner,{old:1});
    secure.deleteItemAsync.mockRejectedValueOnce(new Error('cleanup failed'));
    await expect(writeProtected(owner,{new:2})).resolves.toBeUndefined();
    expect(await readProtected(owner)).toEqual({new:2});
    await writeProtected(owner,{new:3});
    expect(await readProtected(owner)).toEqual({new:3});
    await clearProtected(owner);
    expect(mockData.size).toBe(0);
  });
  test('required cleanup reports failure but retains the committed update', async () => {
    await writeProtected(owner,{old:1});
    secure.deleteItemAsync.mockRejectedValueOnce(new Error('cleanup failed'));
    await expect(writeProtected(owner,{new:2},true)).rejects.toThrow('cleanup could not be confirmed');
    expect(await readProtected(owner)).toEqual({new:2});
    await clearProtected(owner);
    expect(mockData.size).toBe(0);
  });
  test('concurrent failed write does not poison the queue', async () => {
    secure.setItemAsync.mockRejectedValueOnce(new Error('write failed'));
    const a = ResultStorage.save(owner,cas);
    const b = ResultStorage.save(owner,symptom);
    const outcomes = await Promise.allSettled([a,b]);
    expect(outcomes.map(x=>x.status)).toEqual(['rejected','fulfilled']);
    expect(await ResultStorage.getAll(owner)).toEqual({cas:[],symptom:[symptom]});
  });
  test.each([null, [], 1, {}, {cas:[],symptom:[],drafts:null},{cas:[{}],symptom:[],drafts:{}},{cas:[],symptom:[{}],drafts:{}},{cas:[],symptom:null,drafts:{}}].map(value => [value]))('handles corrupted snapshot %#', async value => {
    // A literal null is treated as no snapshot, so it is checked separately below.
    putRaw(JSON.stringify(value));
    if(value===null) expect(await ResultStorage.getAll(owner)).toEqual({cas:[],symptom:[]});
    else await expect(ResultStorage.getAll(owner)).rejects.toThrow('invalid format');
  });
  test('clears just the requested draft and result category', async () => {
    await ResultStorage.save(owner,cas);
    await ResultStorage.save(owner,symptom);
    await ResultStorage.saveDraft(owner,'cas',draft);
    await ResultStorage.saveDraft(owner,'symptom',draft);
    await ResultStorage.clearDraft(owner,'cas');
    expect(await ResultStorage.getDraft(owner,'cas')).toBeNull();
    expect(await ResultStorage.getDraft(owner,'symptom')).toEqual(draft);
    await ResultStorage.remove(owner,'cas');
    expect(await ResultStorage.getAll(owner)).toEqual({cas:[],symptom:[symptom]});
    expect(await ResultStorage.getDraft(owner,'symptom')).toEqual(draft);
    await ResultStorage.clearAll(owner);
    expect(await ResultStorage.getDraft(owner,'symptom')).toBeNull();
  });
});
