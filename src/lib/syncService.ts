import { doc, setDoc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { SpreadsheetData } from '../types';

export const syncSpreadsheetToFirestore = async (spreadsheetId: string, tabName: string, data: SpreadsheetData) => {
  try {
    const docRef = doc(db, 'spreadsheets_sync', `${spreadsheetId}_${tabName}`);
    await setDoc(docRef, {
      ...data,
      lastSync: Date.now()
    });
    console.log(`Planilha ${tabName} sincronizada com Firestore`);
  } catch (error) {
    console.error('Erro ao sincronizar com Firestore:', error);
  }
};

export const getSpreadsheetFromFirestore = async (spreadsheetId: string, tabName: string): Promise<SpreadsheetData | null> => {
  try {
    const docRef = doc(db, 'spreadsheets_sync', `${spreadsheetId}_${tabName}`);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data() as SpreadsheetData;
    }
    return null;
  } catch (error) {
    console.error('Erro ao ler do Firestore:', error);
    return null;
  }
};
