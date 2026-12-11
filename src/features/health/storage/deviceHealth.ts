import * as SecureStore from 'expo-secure-store';
import { createHealthRepository } from './healthRepository';
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export const deviceHealth = createHealthRepository({
  available: () => SecureStore.isAvailableAsync(),
  read: key => SecureStore.getItemAsync(key, options),
  write: (key, value) => SecureStore.setItemAsync(key, value, options),
  remove: key => SecureStore.deleteItemAsync(key, options),
});
