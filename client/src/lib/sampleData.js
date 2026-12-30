/**
 * Built-in retail example: about 200 orders and a customers table to join, made by a fixed
 * recipe so every visitor sees the same data. The problems planted below cover every issue
 * type in dataQuality.js. TOUR_QUESTIONS come with SQL, so the tour needs no AI key.
 */

const PRODUCTS = [
  ["Desk Lamp", "Home", 24.5],
  ["Coffee Maker", "Home", 79],
  ["Running Shoes", "Sports", 95],
  ["Yoga Mat", "Sports", 28],
  ["Headphones", "Electronics", 149],
  ["Phone Case", "Electronics", 18],
  ["Backpack", "Travel", 64],
];
const REGIONS = ["West", "East", "South", "North", "West"]; // West twice, so it leads.
const CHANNELS = ["Online", "Store", "Online"];
const SEGMENTS = ["Consumer", "Business", "Student"];
const CITIES = ["Dallas", "Austin", "Denver", "Seattle", "Boston"];
const FIRST = ["Ava", "Ben", "Chloe", "Dev", "Elena", "Farid", "Grace", "Hugo"];
const LAST = ["Shah", "Miller", "Garcia", "Chen", "Okafor"];

const ORDER_COUNT = 200;
const CUSTOMER_COUNT = 40;

/** Small fixed-seed random generator (a linear congruential generator). */
function makeRandom(seed) {
  let state = seed;
  return (below) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * below);
  };
}

const customerId = (n) => `C-${100 + n}`;
const isoDate = (day) => new Date(Date.UTC(2024, 0, 1 + day)).toISOString().slice(0, 10);
const csvCell = (v) => (/[",\n]|^\s|\s$/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const toCsv = (columns, rows) => [columns, ...rows.map((r) => columns.map((c) => r[c]))].map((cells) => cells.map(csvCell).join(",")).join("\n");

function makeOrders() {
  const random = makeRandom(7);
  const orders = Array.from({ length: ORDER_COUNT }, (_, i) => {
    const [product, category, price] = PRODUCTS[random(PRODUCTS.length)];
    const quantity = 1 + random(5);
    return {
      order_id: `ORD-${1001 + i}`,
      order_date: isoDate(Math.floor((i * 365) / ORDER_COUNT)),
      customer_id: customerId(random(CUSTOMER_COUNT)),
      region: REGIONS[random(REGIONS.length)],
      channel: CHANNELS[random(CHANNELS.length)],
      category,
      product,
      quantity,
      "Unit Price": price,
      revenue: quantity * price,
    };
  });

  const each = (positions, change) => positions.forEach((i) => change(orders[i]));
  // Missing values
  each([12, 47, 88, 131, 176], (o) => (o.region = ""));
  each([20, 21, 60, 61, 62, 95, 110, 111, 140, 150, 151, 190], (o) => (o.channel = ""));
  // Inconsistent categories: case and a trailing space
  each([5, 33, 71], (o) => (o.region = "west"));
  each([18, 102], (o) => (o.region = "East "));
  // Type mismatch: words in a number column
  each([54, 119], (o) => (o.quantity = "two"));
  each([163], (o) => (o.quantity = "N/A"));
  // Outliers: the decimal point slipped two places
  each([77, 145], (o) => {
    o["Unit Price"] *= 100;
    o.revenue *= 100;
  });
  // Customers who aren't in the customers table
  each([30, 99, 180], (o) => (o.customer_id = "C-999"));
  // Exact duplicate rows
  for (const i of [185, 120, 64, 9]) orders.splice(i + 1, 0, { ...orders[i] });
  // High cardinality needs no planting: order_id is almost unique.
  return orders;
}

function makeCustomers() {
  const random = makeRandom(21);
  return Array.from({ length: CUSTOMER_COUNT }, (_, i) => ({
    customer_id: customerId(i),
    customer_name: `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length)]}`,
    segment: SEGMENTS[random(SEGMENTS.length)],
    city: CITIES[random(CITIES.length)],
  }));
}

export const SAMPLE_FILE_NAME = "sample_retail_orders.csv";
export const SAMPLE_CUSTOMERS_FILE_NAME = "customers.csv";

export const getSampleOrdersCsv = () => {
  const orders = makeOrders();
  return toCsv(Object.keys(orders[0]), orders);
};
export const getSampleCustomersCsv = () => {
  const customers = makeCustomers();
  return toCsv(Object.keys(customers[0]), customers);
};

/** Pass each one to runSql(sql, { question, explanation, chart_type, chart_config }). */
export const TOUR_QUESTIONS = [
  {
    id: "outliers",
    question: "Which orders look far too big?",
    explanation: "The largest orders. Two have a unit price about 100 times too high, as if the decimal point slipped.",
    sql: 'SELECT order_id, product, quantity, "Unit Price", revenue FROM data ORDER BY revenue DESC LIMIT 5',
    chart_type: "table",
    chart_config: {},
    needsSecondTable: false,
  },
  {
    id: "regions",
    question: "Are region names written the same way?",
    explanation: "Counts every spelling. Differences in case or a hidden space split one region into several.",
    sql: "SELECT region, COUNT(*) AS orders FROM data GROUP BY region ORDER BY LOWER(TRIM(region))",
    chart_type: "bar",
    chart_config: { x_column: "region", y_column: "orders", title: "Orders by region, as written" },
    needsSecondTable: false,
  },
  {
    id: "clean-regions",
    question: "What is a typical order worth in each region?",
    explanation: "Joins up the region spellings, then leaves out blank regions and the two oversized orders.",
    sql: "SELECT UPPER(TRIM(region)) AS clean_region, COUNT(*) AS orders, ROUND(AVG(revenue), 2) AS avg_order FROM data WHERE region IS NOT NULL AND revenue < 1000 GROUP BY UPPER(TRIM(region)) HAVING COUNT(*) >= 10 ORDER BY avg_order DESC",
    chart_type: "bar",
    chart_config: { x_column: "clean_region", y_column: "avg_order", title: "Average order by region, cleaned" },
    needsSecondTable: false,
  },
  {
    id: "monthly",
    question: "How does revenue change month by month?",
    explanation: "Adds up revenue for each month, leaving out the two oversized orders. The four duplicate orders are still counted.",
    sql: "SELECT DATE_TRUNC('month', order_date) AS month, SUM(revenue) AS revenue FROM data WHERE revenue < 1000 GROUP BY DATE_TRUNC('month', order_date) ORDER BY month",
    chart_type: "line",
    chart_config: { x_column: "month", y_column: "revenue", title: "Revenue by month" },
    needsSecondTable: false,
  },
  {
    id: "segments",
    question: "Which customer segments spend the most?",
    explanation: "Joins orders to customers. Orders from customers missing in that table drop out. Revenue still includes the four duplicate orders.",
    sql: "SELECT c.segment, COUNT(DISTINCT d.order_id) AS orders, SUM(d.revenue) AS revenue FROM data d INNER JOIN customers c ON d.customer_id = c.customer_id WHERE d.revenue < 1000 GROUP BY c.segment ORDER BY revenue DESC",
    chart_type: "bar",
    chart_config: { x_column: "segment", y_column: "revenue", title: "Revenue by customer segment" },
    needsSecondTable: true,
  },
];
