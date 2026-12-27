export const roles={
 ADMINISTRADOR:['product','prices','customer','supplier','sale','trade','reserve','release','repair','status','cash','return','catalog','costs','warranty','claim'],
 VENDEDOR:['customer','sale','reserve','release'],
 TECNICO:['repair','status'],
 CAJERO:['cash','sale']
}
export type Role=keyof typeof roles
export const can=(role:string,action:string)=>role==='PROPIETARIO'||roles[role as Role]?.includes(action)===true
