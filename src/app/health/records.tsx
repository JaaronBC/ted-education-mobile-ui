import { Alert, ScrollView, Share, View } from 'react-native';
import { router } from 'expo-router';
import AppButton from '@/components/ui/app-button';
import AppCard from '@/components/ui/app-card';
import { AppText } from '@/components/ui/AppText';
import { useHealthWorkspace } from '@/features/health/storage/HealthWorkspace';
import { emptyHealth } from '@/features/health/storage/healthRepository';
import { sessionGeneration } from '@/services/sessionTokens';

export default function RecordsScreen() {
  const { data, update, busy } = useHealthWorkspace();
  function shareRecords() {
    const epoch = sessionGeneration();
    Alert.alert('Share local health records?', 'The export includes sensitive information and is not encrypted. Only share with a trusted recipient. This does not include original PDF files or Track records.', [
      {text:'Cancel',style:'cancel'},
      {text:'Share',onPress:()=>{
        if (epoch !== sessionGeneration()) return;
        void Share.share({message: JSON.stringify({schema:'ted-local-health-v1',exportedAt:new Date().toISOString(),records:data},null,2)}).catch(()=>{if(epoch===sessionGeneration()) Alert.alert('Unable to share records.');});
      }},
    ]);
  }
  function clearRecords() {
    const epoch = sessionGeneration();
    Alert.alert('Delete all local My Health records?', 'This cannot be undone. Previously exported copies and Track records are not affected.', [
      {text:'Cancel',style:'cancel'}, {text:'Delete',style:'destructive',onPress:()=>{if(epoch===sessionGeneration())void update(emptyHealth);}},
    ]);
  }
  return <ScrollView contentContainerStyle={{padding:16,gap:12}}>
    <AppText accessibilityRole="header" style={{fontSize:22,fontWeight:'bold'}}>Local health records</AppText>
    <AppText>Records belong to this account on this device. Original documents and cloud synchronization are not available.</AppText>
    <AppCard><AppText>{`Lab reports: ${data.labs.length}`}</AppText><AppButton title="View lab records" onPress={()=>router.replace('/health/labs')}/></AppCard>
    <AppCard><AppText>{`Imaging records: ${data.imaging.length}`}</AppText><AppButton title="View imaging records" onPress={()=>router.replace('/health/imaging')}/></AppCard>
    <AppCard><AppText>{`Medications: ${data.medications.length}; dose logs: ${data.logs.length}`}</AppText><AppButton title="View medications" onPress={()=>router.replace('/health/medications')}/></AppCard>
    <AppCard><AppText>{`Treatments: ${data.treatments.length}; notes: ${data.notes.length}`}</AppText><AppButton title="View treatments" onPress={()=>router.replace('/health/treatments')}/></AppCard>
    <View style={{gap:10}}><AppButton title="Share local records" disabled={busy} onPress={shareRecords}/><AppButton title="Delete all local health records" variant="secondary" disabled={busy} onPress={clearRecords}/></View>
  </ScrollView>;
}
