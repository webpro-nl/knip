import { Cart } from '~/cart';

const { total } = new Cart();

export const App = () => <p>{total}</p>;
