import {AppstoreOutlined,ShopOutlined,TeamOutlined,TruckOutlined,ShoppingCartOutlined,SwapOutlined,CalendarOutlined,ToolOutlined,WalletOutlined,SafetyCertificateOutlined,BarChartOutlined,UserSwitchOutlined,GlobalOutlined} from '@ant-design/icons'
import {Dashboard} from './dashboard'
import {records} from './records'
import {Entry,EntryTitle} from './entry'
import {Photos} from './photos'
import {Navigation,Header} from './navigation'
export const icons={
 Inicio:<AppstoreOutlined/>,Inventario:<ShopOutlined/>,Clientes:<TeamOutlined/>,Proveedores:<TruckOutlined/>,
 Ventas:<ShoppingCartOutlined/>,Permutas:<SwapOutlined/>,Reservas:<CalendarOutlined/>,Reparaciones:<ToolOutlined/>,
 Caja:<WalletOutlined/>,Garantías:<SafetyCertificateOutlined/>,Reportes:<BarChartOutlined/>,
 Empleados:<UserSwitchOutlined/>,Catálogo:<GlobalOutlined/>
}
export const branding={
 Dashboard,records,Entry,EntryTitle,icons,Photos,Navigation,Header,
 descriptions:{
 Inicio:'Consultá las ventas, la caja y los pendientes del día.',
 Inventario:'Buscá productos por nombre, IMEI o código de barras.',
 Clientes:'Consultá los datos de contacto de tus clientes.',
 Proveedores:'Revisá las compras y los saldos por proveedor.',
 Ventas:'Registrá cobros y consultá los comprobantes de venta.',
 Permutas:'Consultá los equipos recibidos y las diferencias de pago.',
 Reservas:'Controlá las señas y los vencimientos de equipos reservados.',
 Reparaciones:'Consultá el estado de cada equipo y su presupuesto.',
 Caja:'Revisá los ingresos y egresos por medio de pago.',
 Garantías:'Consultá las coberturas, los vencimientos y los reclamos.',
 Reportes:'Compará facturación, ganancias y caja por período.',
 Empleados:'Administrá los accesos y roles de tu equipo.',
 Catálogo:'Elegí qué productos y precios aparecen en tu tienda.'
 },
 logo:<img className="web-logo" src="/misistemaplus.png" alt="Mi Sistema Plus" width={2172} height={724}/>,
}
