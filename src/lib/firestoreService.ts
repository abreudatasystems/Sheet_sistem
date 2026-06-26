import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp,
  writeBatch
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { logger } from './logger';
import { sanitizeRowValues } from './sanitize';
import { FirestoreTableMeta, SpreadsheetData, ColumnConfig } from '../types';

export interface AuditLog {
  id: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  tableId: string;
  rowId: string;
  userEmail: string;
  timestamp: number;
  details?: string;
}

export async function logActivity(tenantId: string, action: 'CREATE' | 'UPDATE' | 'DELETE', tableId: string, rowId: string, details?: string) {
  try {
    const userEmail = auth.currentUser?.email || 'Sistema';
    const logsRef = collection(db, `tenants/${tenantId}/audit_logs`);
    await addDoc(logsRef, {
      action,
      tableId,
      rowId,
      userEmail,
      details: details || '',
      timestamp: serverTimestamp()
    });
  } catch (err) {
    logger.error('Falha ao registrar auditoria', err);
  }
}

export async function fetchAuditLogs(tenantId: string): Promise<AuditLog[]> {
  try {
    const logsRef = collection(db, `tenants/${tenantId}/audit_logs`);
    const q = query(logsRef, orderBy('timestamp', 'desc'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        action: data.action,
        tableId: data.tableId,
        rowId: data.rowId,
        userEmail: data.userEmail,
        timestamp: data.timestamp?.toMillis ? data.timestamp.toMillis() : Date.now(),
        details: data.details
      };
    });
  } catch (err) {
    logger.error('Falha ao buscar logs de auditoria', err);
    return [];
  }
}

/**
 * Fetch all tables for a specific tenant
 */
export async function getTables(tenantId: string): Promise<FirestoreTableMeta[]> {
  try {
    const tablesRef = collection(db, `tenants/${tenantId}/tables`);
    const q = query(tablesRef, orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    
    return snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        title: data.title || 'Tabela Sem Nome',
        createdAt: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now()
      };
    });
  } catch (error) {
    logger.error('Erro ao buscar tabelas do Firestore', error);
    throw error;
  }
}

/**
 * Create a new table
 */
export async function createTable(
  tenantId: string, 
  title: string, 
  columnsConfigs: Record<string, ColumnConfig> = {}
): Promise<FirestoreTableMeta> {
  try {
    const tablesRef = collection(db, `tenants/${tenantId}/tables`);
    const newTableRef = await addDoc(tablesRef, {
      title,
      columnsConfigs,
      createdAt: serverTimestamp()
    });

    return {
      id: newTableRef.id,
      title,
      createdAt: Date.now()
    };
  } catch (error) {
    logger.error('Erro ao criar tabela no Firestore', error);
    throw error;
  }
}

/**
 * Fetch the configuration for a specific table
 */
export async function getTableConfig(
  tenantId: string, 
  tableId: string
): Promise<Record<string, ColumnConfig>> {
  try {
    const docRef = doc(db, `tenants/${tenantId}/tables/${tableId}`);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists() && docSnap.data().columnsConfigs) {
      return docSnap.data().columnsConfigs;
    }
    return {};
  } catch (error) {
    logger.error('Erro ao buscar configs da tabela', error);
    throw error;
  }
}

/**
 * Update the configuration of a specific table
 */
export async function updateTableColumns(
  tenantId: string, 
  tableId: string, 
  columnsConfigs: Record<string, ColumnConfig>
): Promise<void> {
  try {
    const docRef = doc(db, `tenants/${tenantId}/tables/${tableId}`);
    await updateDoc(docRef, { columnsConfigs });
  } catch (error) {
    logger.error('Erro ao atualizar configs da tabela', error);
    throw error;
  }
}

/**
 * Delete a table and all its rows (subcollection)
 * Note: Firestore doesn't automatically delete subcollections when the parent doc is deleted.
 * For a real production app, this should be a Cloud Function or batch deletion.
 * Doing a client-side batch delete here for simplicity.
 */
export async function deleteTable(tenantId: string, tableId: string): Promise<void> {
  try {
    const rowsRef = collection(db, `tenants/${tenantId}/tables/${tableId}/rows`);
    const rowsSnapshot = await getDocs(rowsRef);

    // Firestore writeBatch supports up to 500 operations per commit
    const BATCH_SIZE = 490;
    const docs = rowsSnapshot.docs;
    for (let i = 0; i < docs.length; i += BATCH_SIZE) {
      const batch = writeBatch(db);
      docs.slice(i, i + BATCH_SIZE).forEach(d => batch.delete(d.ref));
      await batch.commit();
    }

    const tableRef = doc(db, `tenants/${tenantId}/tables/${tableId}`);
    await deleteDoc(tableRef);
  } catch (error) {
    logger.error('Erro ao deletar tabela', error);
    throw error;
  }
}

/**
 * Fetch data for a specific table
 */
export async function fetchTableData(
  tenantId: string, 
  tableId: string,
  tableName: string,
  columnsConfigs: Record<string, ColumnConfig>
): Promise<SpreadsheetData> {
  try {
    const rowsRef = collection(db, `tenants/${tenantId}/tables/${tableId}/rows`);
    // Order by creation time if we add a timestamp, else just fetch. Let's add timestamp on create.
    const q = query(rowsRef, orderBy('createdAt', 'asc'));
    const snapshot = await getDocs(q);
    
    // The UI expects an array of headers and an array of arrays for rows.
    // We determine headers from columnsConfigs or from data keys.
    let headers = Object.keys(columnsConfigs);
    
    // If no configs yet, try to infer from first document (fallback)
    if (headers.length === 0 && snapshot.docs.length > 0) {
       const firstData = snapshot.docs[0].data();
       headers = Object.keys(firstData).filter(k => k !== 'createdAt');
    }

    const rows: string[][] = [];
    const rowIds: string[] = [];

    snapshot.docs.forEach(doc => {
      const data = doc.data();
      rowIds.push(doc.id);
      
      const rowArray = headers.map(header => {
        return data[header] !== undefined ? String(data[header]) : '';
      });
      rows.push(rowArray);
    });

    return {
      headers,
      rows,
      rowIds,
      sheetName: tableName
    };
  } catch (error) {
    logger.error('Erro ao buscar dados da tabela', error);
    throw error;
  }
}

/**
 * Append a row to a table
 */
export async function appendRow(
  tenantId: string, 
  tableId: string, 
  headers: string[], 
  rowValues: string[]
): Promise<void> {
  try {
    const rowsRef = collection(db, `tenants/${tenantId}/tables/${tableId}/rows`);
    const safeValues = sanitizeRowValues(rowValues);

    const rowData: Record<string, any> = { createdAt: serverTimestamp() };
    headers.forEach((header, index) => {
      rowData[header] = safeValues[index] ?? '';
    });

    const docRef = await addDoc(rowsRef, rowData);
    await logActivity(tenantId, 'CREATE', tableId, docRef.id, `Criou registro: ${safeValues[0] || 'N/A'}`);
  } catch (error) {
    logger.error('Erro ao adicionar linha', error);
    throw error;
  }
}

/**
 * Update a row in a table
 */
export async function updateRow(
  tenantId: string, 
  tableId: string, 
  rowId: string, 
  headers: string[], 
  rowValues: string[]
): Promise<void> {
  try {
    const docRef = doc(db, `tenants/${tenantId}/tables/${tableId}/rows/${rowId}`);
    const safeValues = sanitizeRowValues(rowValues);

    const rowData: Record<string, any> = {};
    headers.forEach((header, index) => {
      rowData[header] = safeValues[index] ?? '';
    });

    await updateDoc(docRef, rowData);
    await logActivity(tenantId, 'UPDATE', tableId, rowId, `Atualizou registro: ${safeValues[0] || 'N/A'}`);
  } catch (error) {
    logger.error('Erro ao atualizar linha', error);
    throw error;
  }
}

/**
 * Delete a row in a table
 */
export async function deleteRow(
  tenantId: string, 
  tableId: string, 
  rowId: string
): Promise<void> {
  try {
    const docRef = doc(db, `tenants/${tenantId}/tables/${tableId}/rows/${rowId}`);
    await deleteDoc(docRef);
    await logActivity(tenantId, 'DELETE', tableId, rowId, `Apagou registro ID: ${rowId}`);
  } catch (error) {
    logger.error('Erro ao deletar linha', error);
    throw error;
  }
}
