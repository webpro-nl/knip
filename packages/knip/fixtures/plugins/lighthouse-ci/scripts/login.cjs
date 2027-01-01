module.exports = async (browser, { url }) => {
  const page = await browser.newPage();
  await page.goto(url);
  await page.type('#username', 'admin');
  await page.click('[type="submit"]');
  await page.close();
};
