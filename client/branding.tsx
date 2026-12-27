import {AppstoreOutlined,ShopOutlined,TeamOutlined,TruckOutlined,ShoppingCartOutlined,SwapOutlined,CalendarOutlined,ToolOutlined,WalletOutlined,SafetyCertificateOutlined,BarChartOutlined,UserSwitchOutlined,GlobalOutlined} from '@ant-design/icons'
import {Dashboard} from './dashboard'
import {records} from './records'
import {Entry,EntryTitle} from './entry'
import {Photos} from './photos'
export const icons={
 Inicio:<AppstoreOutlined/>,Inventario:<ShopOutlined/>,Clientes:<TeamOutlined/>,Proveedores:<TruckOutlined/>,
 Ventas:<ShoppingCartOutlined/>,Permutas:<SwapOutlined/>,Reservas:<CalendarOutlined/>,Reparaciones:<ToolOutlined/>,
 Caja:<WalletOutlined/>,Garantías:<SafetyCertificateOutlined/>,Reportes:<BarChartOutlined/>,
 Empleados:<UserSwitchOutlined/>,Catálogo:<GlobalOutlined/>
}
export const branding={
 Dashboard,records,Entry,EntryTitle,icons,Photos,
 logo:<img className="web-logo" src="/misistemaplus.png" alt="Mi Sistema Plus" width={2172} height={724}/>,
}
