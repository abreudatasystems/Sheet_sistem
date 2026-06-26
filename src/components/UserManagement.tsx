import React, { useState, useEffect } from 'react';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, doc, setDoc, getDocs, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Users, UserPlus, Trash2, Shield } from 'lucide-react';
import { motion } from 'motion/react';
import { useToast } from '../hooks/useToast';
import { logger } from '../lib/logger';
import { SpreadsheetSession } from '../types';

// Cria um app secundário apenas para registrar novos usuários sem deslogar o Admin
const SECONDARY_APP_NAME = "SecondaryAppForCreation";
const secondaryApp = getApps().find(a => a.name === SECONDARY_APP_NAME) || initializeApp(
  {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  },
  SECONDARY_APP_NAME
);
const secondaryAuth = getAuth(secondaryApp);

interface UserDoc {
  uid: string;
  email: string;
  role: 'client';
  createdAt: number;
  permissions: {
    spreadsheetId: string;
    tabs: {
      title: string;
      canView: boolean;
      canCreate: boolean;
      canEdit: boolean;
      canDelete: boolean;
    }[];
  }[];
}

interface UserManagementProps {
  activeSessions: SpreadsheetSession[];
}

export function UserManagement({ activeSessions }: UserManagementProps) {
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Estados para Modal de Permissões
  const [editingUser, setEditingUser] = useState<UserDoc | null>(null);
  const [savingPermissions, setSavingPermissions] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const querySnapshot = await getDocs(collection(db, 'users'));
      const usersList: UserDoc[] = [];
      querySnapshot.forEach((doc) => {
        usersList.push(doc.data() as UserDoc);
      });
      setUsers(usersList);
    } catch (err) {
      logger.error('Erro ao buscar usuários', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError('A senha deve ter no mínimo 8 caracteres.');
      return;
    }
    setIsCreating(true);
    setError(null);
    try {
      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, email, password);
      const newUser = userCredential.user;
      await signOut(secondaryAuth);

      const userProfile: UserDoc = {
        uid: newUser.uid,
        email: newUser.email!,
        role: 'client',
        createdAt: Date.now(),
        permissions: [] // Permissões começam vazias
      };

      await setDoc(doc(db, 'users', newUser.uid), userProfile);
      
      setEmail('');
      setPassword('');
      setShowCreateForm(false);
      fetchUsers();
      showToast('Usuário criado com sucesso!', 'success');
    } catch (err: any) {
      logger.error('Erro ao criar usuário', err);
      setError('Falha ao criar usuário: ' + err.message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteUser = async (uid: string) => {
    if (!window.confirm('Tem certeza? Isso deletará as permissões deste usuário (A conta de Auth precisa ser deletada manualmente no Console do Firebase).')) return;
    try {
      await deleteDoc(doc(db, 'users', uid));
      fetchUsers();
    } catch (err) {
      logger.error('Erro ao excluir usuário', err);
      showToast('Erro ao excluir dados do usuário.', 'error');
    }
  };

  const handleTogglePermission = (spreadsheetId: string, tabTitle: string, permissionType: 'canView' | 'canCreate' | 'canEdit' | 'canDelete') => {
    if (!editingUser) return;
    
    const newPermissions = [...editingUser.permissions];
    let sheetPerm = newPermissions.find(p => p.spreadsheetId === spreadsheetId);
    
    if (!sheetPerm) {
      sheetPerm = { spreadsheetId, tabs: [] };
      newPermissions.push(sheetPerm);
    }
    
    let tabPerm = sheetPerm.tabs.find(t => t.title === tabTitle);
    if (!tabPerm) {
      tabPerm = { title: tabTitle, canView: false, canCreate: false, canEdit: false, canDelete: false };
      sheetPerm.tabs.push(tabPerm);
    }
    
    tabPerm[permissionType] = !tabPerm[permissionType];
    
    setEditingUser({ ...editingUser, permissions: newPermissions });
  };

  const savePermissions = async () => {
    if (!editingUser) return;
    setSavingPermissions(true);
    try {
      await setDoc(doc(db, 'users', editingUser.uid), {
        permissions: editingUser.permissions
      }, { merge: true });
      showToast('Permissões atualizadas com sucesso!', 'success');
      setEditingUser(null);
      fetchUsers();
    } catch (err) {
      logger.error('Erro ao salvar permissões', err);
      showToast('Falha ao salvar permissões.', 'error');
    } finally {
      setSavingPermissions(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="p-4 sm:p-6 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
        <div>
          <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            Gestão de Usuários (RBAC)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Crie acessos para clientes ou funcionários e defina o que eles podem ver e editar.
          </p>
        </div>
        <button
          onClick={() => setShowCreateForm(!showCreateForm)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2"
        >
          {showCreateForm ? 'Cancelar' : <><UserPlus className="w-4 h-4" /> Novo Usuário</>}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {showCreateForm && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="mb-6 bg-slate-50 border border-slate-200 rounded-xl p-5"
          >
            <h3 className="text-sm font-bold text-slate-800 mb-4">Adicionar Novo Cliente</h3>
            {error && <div className="text-red-500 text-xs mb-3 font-bold bg-red-50 p-2 rounded">{error}</div>}
            <form onSubmit={handleCreateUser} className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="E-mail do usuário"
                  required
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-600 focus:border-transparent outline-none"
                />
              </div>
              <div className="flex-1">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Senha (mín. 8 caracteres)"
                  required
                  minLength={8}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-600 focus:border-transparent outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isCreating}
                className="bg-slate-900 text-white px-6 py-2 rounded-lg text-sm font-bold disabled:opacity-50 whitespace-nowrap"
              >
                {isCreating ? 'Criando...' : 'Salvar Usuário'}
              </button>
            </form>
          </motion.div>
        )}

        {loading ? (
          <div className="py-10 text-center text-slate-400">Carregando usuários...</div>
        ) : users.length === 0 ? (
          <div className="py-16 text-center text-slate-400 border-2 border-dashed border-slate-200 rounded-xl">
            Nenhum usuário cadastrado ainda.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {users.map(user => (
              <div key={user.uid} className="border border-slate-200 rounded-xl p-4 bg-white shadow-sm hover:shadow-md transition">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold">
                      {user.email.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-800 truncate max-w-[150px]" title={user.email}>{user.email}</h4>
                      <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-bold uppercase">{user.role}</span>
                    </div>
                  </div>
                  <button 
                    onClick={() => handleDeleteUser(user.uid)}
                    className="text-slate-400 hover:text-red-500 p-1"
                    title="Excluir Usuário"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100">
                  <button 
                    onClick={() => setEditingUser(user)}
                    className="w-full bg-slate-50 hover:bg-slate-100 text-indigo-600 border border-slate-200 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Configurar Permissões
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Permission Modal */}
      {editingUser && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl"
          >
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-black text-slate-800 text-lg">Permissões de Acesso</h3>
                <p className="text-xs text-slate-500">Configurando acessos para: <b>{editingUser.email}</b></p>
              </div>
              <button onClick={() => setEditingUser(null)} className="text-slate-400 hover:text-slate-700 font-bold text-xs px-3 py-1 bg-slate-100 rounded-lg">Fechar</button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-5 bg-slate-50 space-y-4">
              {activeSessions.length === 0 ? (
                <div className="text-center text-slate-400 text-xs py-10">Você não tem nenhuma planilha ativa no painel principal para liberar acesso.</div>
              ) : (
                activeSessions.map(session => (
                  <div key={session.databaseId} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-indigo-50 border-b border-indigo-100 px-4 py-3">
                      <h4 className="font-bold text-indigo-800 text-sm">{session.databaseTitle}</h4>
                      <p className="text-[10px] text-indigo-500">ID: {session.databaseId.substring(0,10)}...</p>
                    </div>
                    <div className="p-4 space-y-3">
                      {session.tables.map(tab => {
                        const sheetPerm = editingUser.permissions.find(p => p.spreadsheetId === session.databaseId);
                        const tabPerm = sheetPerm?.tabs.find(t => t.title === tab.title) || { canView: false, canCreate: false, canEdit: false, canDelete: false };

                        return (
                          <div key={tab.title} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-50 rounded-lg border border-slate-100">
                            <span className="font-bold text-xs text-slate-700 w-1/3">{tab.title}</span>
                            <div className="flex items-center gap-4 flex-wrap">
                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <input type="checkbox" className="accent-indigo-600 w-4 h-4" checked={tabPerm.canView} onChange={() => handleTogglePermission(session.databaseId, tab.title, 'canView')} />
                                <span className="text-xs text-slate-600 font-medium">Ver</span>
                              </label>
                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <input type="checkbox" className="accent-emerald-600 w-4 h-4" checked={tabPerm.canCreate} onChange={() => handleTogglePermission(session.databaseId, tab.title, 'canCreate')} />
                                <span className="text-xs text-slate-600 font-medium">Criar</span>
                              </label>
                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <input type="checkbox" className="accent-amber-500 w-4 h-4" checked={tabPerm.canEdit} onChange={() => handleTogglePermission(session.databaseId, tab.title, 'canEdit')} />
                                <span className="text-xs text-slate-600 font-medium">Editar</span>
                              </label>
                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <input type="checkbox" className="accent-red-500 w-4 h-4" checked={tabPerm.canDelete} onChange={() => handleTogglePermission(session.databaseId, tab.title, 'canDelete')} />
                                <span className="text-xs text-slate-600 font-medium">Excluir</span>
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
            
            <div className="p-4 border-t border-slate-200 bg-white flex justify-end">
              <button 
                onClick={savePermissions}
                disabled={savingPermissions}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
              >
                {savingPermissions ? 'Salvando...' : 'Salvar Permissões'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
