-- Demo accounts (same as the prototype's demo logins). Run once after the migration.
select private.create_auth_user('admin@yao.demo',  'admin123',  'staff', 'admin',  '{"name":"Yaw Owusu","phone":"0244099138"}');
select private.create_auth_user('staff@yao.demo',  'staff123',  'staff', 'staff',  '{"name":"Ama Kusi","phone":"0201112233"}');
select private.create_auth_user('driver@yao.demo', 'driver123', 'staff', 'driver', '{"name":"Kwame Asare","phone":"0557778899"}');
select private.create_auth_user('kofi@example.com','demo1234',  'customer', null,  '{"name":"Kofi Mensah","business":"Kofi''s Cold Store, Madina","phone":"0249876543","address":"Madina Zongo Junction, Accra"}');
