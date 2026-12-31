import * as components from './components.tsx';
import * as icons from './icons.tsx';
import * as labels from './labels.ts';
import * as settings from './settings.ts';

const Provider = (props: { components: object; children?: unknown }) => <div />;

const Table = (props: object) => <table />;

const Menu = (props: { labels: object }) => <menu />;

const renderMenu = (labels: object) => <Menu labels={labels} />;

const renderRow = (labels: object) => <Table {...labels} />;

export const loadDialogs = async () => {
  const dialogs = await import('./dialogs.tsx');
  return <Provider components={dialogs} />;
};

export default () => (
  <Provider components={components}>
    <Table {...settings} />
    <icons.Star />
    {renderMenu({})}
    {renderRow({})}
  </Provider>
);
