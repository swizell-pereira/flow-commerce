SELECT 'CREATE DATABASE flowcommerce_notifications'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'flowcommerce_notifications')\gexec

SELECT 'CREATE DATABASE flowcommerce_dashboard'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'flowcommerce_dashboard')\gexec

SELECT 'CREATE DATABASE flowcommerce_attendance'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'flowcommerce_attendance')\gexec

SELECT 'CREATE DATABASE flowcommerce_payments'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'flowcommerce_payments')\gexec

SELECT 'CREATE DATABASE flowcommerce_subscriptions'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'flowcommerce_subscriptions')\gexec

SELECT 'CREATE DATABASE flowcommerce_customers'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'flowcommerce_customers')\gexec

SELECT 'CREATE DATABASE flowcommerce_auth'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'flowcommerce_auth')\gexec
