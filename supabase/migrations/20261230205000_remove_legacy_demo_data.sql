with legacy_demo_products (
  name,
  category,
  price,
  pricing,
  image_url,
  description
) as (
  values
    ('Smash Burger', 'Fast Food', 850, 'piece', 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=620&q=85', 'Double patty · cheddar · house sauce'),
    ('Chicken Shawarma', 'Fast Food', 420, 'piece', 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?auto=format&fit=crop&w=620&q=85', 'Grilled chicken · garlic toum'),
    ('Margherita Pizza', 'Fast Food', 1250, 'piece', 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=620&q=85', 'Mozzarella · basil · tomato'),
    ('Crispy Fries', 'Snacks', 320, 'piece', 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=620&q=85', 'Sea salt · rosemary · aioli'),
    ('Chicken Wings', 'Snacks', 680, 'piece', 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?auto=format&fit=crop&w=620&q=85', 'Sticky honey · sesame · scallion'),
    ('Club Sandwich', 'Fast Food', 590, 'piece', 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=620&q=85', 'Smoked chicken · egg · greens'),
    ('Iced Latte', 'Drinks', 430, 'piece', 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=620&q=85', 'Double espresso · oat milk'),
    ('Fresh Lime Soda', 'Drinks', 280, 'piece', 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=620&q=85', 'Fresh lime · sparkling water'),
    ('Carrot Halwa', 'Sweets', 1200, 'weight', 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=620&q=85', 'Slow-cooked · pistachio · cardamom'),
    ('Chocolate Brownie', 'Sweets', 390, 'piece', 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=620&q=85', 'Belgian chocolate · vanilla cream'),
    ('Garden Salad', 'Others', 520, 'piece', 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=620&q=85', 'Seasonal greens · lemon dressing'),
    ('Grilled Chicken Bowl', 'Others', 940, 'piece', 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=620&q=85', 'Herb rice · grilled chicken · greens')
)
delete from public.products as product
using legacy_demo_products as demo
where product.name = demo.name
  and product.category = demo.category
  and product.price = demo.price
  and product.pricing = demo.pricing
  and product.image_url = demo.image_url
  and product.description = demo.description;

update public.restaurant_settings
set address = '',
    phone = '',
    updated_at = now()
where name = 'KHAN G FOODS'
  and address = '28-C, MM Alam Road, Gulberg III, Lahore'
  and phone = '+92 300 123 4567'
  and invoice_prefix = 'KGF';

delete from public.categories as category
where category.name in ('Fast Food', 'Snacks', 'Drinks', 'Sweets', 'Others')
  and not exists (
    select 1
    from public.products as product
    where product.owner_id = category.owner_id
      and product.category = category.name
  );
