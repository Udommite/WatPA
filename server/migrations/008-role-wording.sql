UPDATE ranks SET name=replace(name,'ยศ','บทบาท'),description=replace(description,'ยศ','บทบาท') WHERE name LIKE '%ยศ%' OR description LIKE '%ยศ%';
