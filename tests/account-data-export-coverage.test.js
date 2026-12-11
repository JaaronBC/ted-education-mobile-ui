/* global jest, test, expect, afterEach */
const assert = require('node:assert/strict');

function harness(platform = 'android') {
  let epoch = 1;
  const calls = [];

  const files = {
    StorageAccessFramework: {
      requestDirectoryPermissionsAsync: async () => {
        calls.push('picker');
        return {granted:true,directoryUri:'content://test'};
      },
      createFileAsync: async () => {
        calls.push('create');
        return 'content://test/file';
      },
    },
    EncodingType:{UTF8:'utf8'},
    writeAsStringAsync: async (_uri, text) => {
      calls.push(['write',JSON.parse(text)]);
    },
    deleteAsync: async () => {
      calls.push('delete');
    },
  };


  jest.doMock('react-native', () => {
    const actual = jest.requireActual('react-native');

    return Object.create(actual, {
      Platform: {
        value: {
          ...actual.Platform,
          OS: platform,
        },
      },
    });
  });

  jest.doMock('expo-file-system/legacy', () => ({
  ...files,
  writeAsStringAsync: (...args) =>
    files.writeAsStringAsync(...args),
  deleteAsync: (...args) =>
    files.deleteAsync(...args),
}));

  jest.doMock('../src/services/sessionTokens', () => ({
    sessionGeneration: () => epoch,
  }));

  let exports;

  jest.isolateModules(() => {
    exports = require(
      '../src/features/profile/utils/accountDataExport'
    );
  });

  return {
    files,
    calls,
    save:exports.saveAccountData,
    changeSession:()=>epoch++
  };
}

function data() {
  const at = '2026-11-01T00:00:00.000Z';

  return {
    formatVersion:2,
    exportedAt:at,
    scope:'account-data-only',
    limits:{
      maximumSessions:200,
      maximumSecurityEvents:1000,
      securityEventWindowDays:90
    },
    account:{
      id:'owner',
      email:'patient@example.test',
      fullName:'Patient',
      gender:null,
      role:'PATIENT',
      preferredLanguage:'en',
      fontScale:1,
      highContrast:false,
      onboardingStep:3,
      onboardingCompletedAt:at,
      emailVerifiedAt:at,
      createdAt:at,
      updatedAt:at
    },
    connectedAccounts:[],
    security:{
      mfaEnabled:false,
      mfaEnabledAt:null,
      sessions:[],
      recentEvents:[]
    },
    completeness:{
      sessionsTruncated:false,
      eventsTruncated:false,
      medicalRecordsIncluded:false,
      avatarFileIncluded:false
    }
  };
}

test('valid V2 export writes only approved JSON',async()=>{
  const h=harness();
  const input=data();
  assert.equal(await h.save(input,1,()=>true,'owner'),true);
  assert.deepEqual(h.calls,['picker','create',['write',input]]);
});

test('V1 remains compatible',async()=>{
  const h=harness();
  const input=data();
  input.formatVersion=1;
  delete input.limits;
  delete input.account.onboardingStep;
  assert.equal(await h.save(input,1,()=>true,'owner'),true);
});

for(const [name,mutate] of [
  ['credential field',d=>d.account.passwordHash='not-allowed'],
  ['foreign account',d=>d.account.id='other'],
  ['unknown export version',d=>d.formatVersion=3],
  ['over-limit events',d=>d.security.recentEvents=Array(1001).fill({type:'x',createdAt:d.exportedAt})],
  ['medical scope',d=>d.completeness.medicalRecordsIncluded=true],
  ['large export',d=>d.account.fullName='x'.repeat(2*1024*1024)]
]) {
  test('rejects '+name+' before opening storage',async()=>{
    const h=harness();
    const input=data();
    mutate(input);

    await assert.rejects(h.save(input,1,()=>true,'owner'));
    assert.deepEqual(h.calls,[]);
  });
}

test('directory denial does not create a file',async()=>{
  const h=harness();

  h.files.StorageAccessFramework.requestDirectoryPermissionsAsync=async()=>({granted:false});

  assert.equal(await h.save(data(),1,()=>true,'owner'),false);
  assert.deepEqual(h.calls,[]);
});

test('session change during directory selection prevents file creation',async()=>{
  const h=harness();

  h.files.StorageAccessFramework.requestDirectoryPermissionsAsync=async()=>{
    h.changeSession();
    return {granted:true,directoryUri:'content://test'};
  };

  await assert.rejects(h.save(data(),1,()=>true,'owner'),/Session changed/);
  assert.deepEqual(h.calls,[]);
});

test('partial write failure removes the file',async()=>{
  const h=harness();
  h.files.writeAsStringAsync=async()=>{throw Error('write failed');};

  await assert.rejects(h.save(data(),1,()=>true,'owner'),/write failed/);
  assert.deepEqual(h.calls,['picker','create','delete']);
});

test('session change after write removes stale export',async()=>{
  const h=harness();
  h.files.writeAsStringAsync=async()=>h.changeSession();

  await assert.rejects(h.save(data(),1,()=>true,'owner'),/Session changed/);
  assert.deepEqual(h.calls,['picker','create','delete']);
});

test('unsupported platform does not request storage',async()=>{
  const h=harness('ios');

  await assert.rejects(h.save(data(),1,()=>true,'owner'),/Android/);
  assert.deepEqual(h.calls,[]);
});


afterEach(() => {
  jest.dontMock('react-native');
  jest.dontMock('expo-file-system/legacy');
  jest.dontMock('../src/services/sessionTokens');
});

test('rejects a null export before touching storage', async () => {
  const h = harness();

  await assert.rejects(
    h.save(null, 1, () => true, 'owner')
  );

  assert.deepEqual(h.calls, []);
});

test('rejects an invalid account structure before writing', async () => {
  const h = harness();
  const input = data();

  input.account = null;

  await assert.rejects(
    h.save(input, 1, () => true, 'owner')
  );

  assert.deepEqual(h.calls, []);
});

test('rejects invalid connected accounts before writing', async () => {
  const h = harness();
  const input = data();

  input.connectedAccounts = null;

  await assert.rejects(
    h.save(input, 1, () => true, 'owner')
  );

  assert.deepEqual(h.calls, []);
});


// TED EXPORT EDGE CASES V1

test.each([
  ['missing field', d => delete d.account.fullName],
  ['nested scalar', d => d.account.fullName = {}],
  ['missing export date', d => d.exportedAt = null],
  ['invalid export date', d => d.exportedAt = 'invalid'],
  ['invalid scope', d => d.scope = 'medical-data'],
  ['excess linked accounts', d => d.connectedAccounts = Array(11).fill({})],
  ['invalid MFA status', d => d.security.mfaEnabled = 'yes'],
  ['invalid MFA timestamp', d => d.security.mfaEnabledAt = 123],
  ['invalid sessions', d => d.security.sessions = null],
  ['excess sessions', d => d.security.sessions = Array(201).fill({})],
  ['invalid event collection', d => d.security.recentEvents = null],
  ['invalid sessionsTruncated', d => d.completeness.sessionsTruncated = 1],
  ['invalid eventsTruncated', d => d.completeness.eventsTruncated = 1],
  ['included avatar', d => d.completeness.avatarFileIncluded = true],
  ['wrong session limit', d => d.limits.maximumSessions = 201],
  ['wrong event limit', d => d.limits.maximumSecurityEvents = 999],
  ['wrong event retention', d => d.limits.securityEventWindowDays = 91],
  ['V1 contains V2 limits', d => {
    d.formatVersion = 1;
    delete d.account.onboardingStep;
  }],
])('rejects %s before opening storage', async (_name, mutate) => {
  const h = harness();
  const input = data();

  mutate(input);

  await assert.rejects(
    h.save(input, 1, () => true, 'owner')
  );

  assert.deepEqual(h.calls, []);
});

test('exports approved linked accounts, sessions and events', async () => {
  const h = harness();
  const input = data();

  input.connectedAccounts = [{
    provider: 'GOOGLE',
    createdAt: input.exportedAt,
  }];

  input.security.sessions = [{
    createdAt: input.exportedAt,
    updatedAt: input.exportedAt,
    expiresAt: input.exportedAt,
    absoluteExpiresAt: input.exportedAt,
    revokedAt: null,
    devicePlatform: 'android',
    lastActiveAt: input.exportedAt,
  }];

  input.security.recentEvents = [{
    type: 'LOGIN',
    createdAt: input.exportedAt,
  }];

  assert.equal(
    await h.save(input, 1, () => true, 'owner'),
    true
  );

  assert.deepEqual(
    h.calls,
    ['picker', 'create', ['write', input]]
  );
});

test('inactive export is rejected before storage access', async () => {
  const h = harness();

  await assert.rejects(
    h.save(data(), 1, () => false, 'owner'),
    /Session changed/
  );

  assert.deepEqual(h.calls, []);
});

test('session invalidation during file creation cleans up the file',
  async () => {
    const h = harness();

    h.files.StorageAccessFramework.createFileAsync = async () => {
      h.calls.push('create');
      h.changeSession();
      return 'content://test/file';
    };

    await assert.rejects(
      h.save(data(), 1, () => true, 'owner'),
      /Session changed/
    );

    assert.deepEqual(h.calls, ['picker', 'create', 'delete']);
  }
);

test('cleanup error must not hide the original export failure',
  async () => {
    const h = harness();

    h.files.writeAsStringAsync = async () => {
      throw Error('write failed');
    };

    h.files.deleteAsync = async () => {
      h.calls.push('delete');
      throw Error('cleanup failed');
    };

    const warn = jest.spyOn(console, 'warn')
      .mockImplementation(() => {});

    try {
      await assert.rejects(
        h.save(data(), 1, () => true, 'owner'),
        /write failed/
      );

      assert.deepEqual(
        h.calls,
        ['picker', 'create', 'delete']
      );

      expect(warn).toHaveBeenCalledWith(
        'Incomplete account export cleanup could not be confirmed.'
      );
    } finally {
      warn.mockRestore();
    }
  }
);
